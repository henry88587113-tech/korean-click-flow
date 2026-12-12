import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const ALLOWED_KEYS = [
  'background_url',
  'logo_url',
  'default_flag_url',
  'layout_json',
  'title_text',
  'info_font_size',
  'title_color',
  'info_color',
  'card_width',
  'card_height',
  'schema_version',
] as const;

function pickTemplatePayload(input: any) {
  const out: Record<string, any> = {};
  for (const key of ALLOWED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(input || {}, key)) out[key] = input[key];
  }
  out.isDefault = true;
  out.schema_version = Number(out.schema_version) || 1;
  return out;
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'get_default');

    if (action === 'get_default') {
      const rows = await base44.entities.StudentCardTemplate.filter({ isDefault: true }, '-updated_date', 20);
      const list = Array.isArray(rows) ? rows : [];
      return Response.json({ ok: true, template: list[0] || null, duplicate_default_count: Math.max(0, list.length - 1) });
    }

    if (user.role !== 'admin') {
      return Response.json({ ok: false, error: 'forbidden' }, { status: 403 });
    }

    if (action === 'save_default') {
      const payload = pickTemplatePayload(body?.template || {});
      if (!payload.background_url) {
        return Response.json({ ok: false, error: 'background_url_required' }, { status: 400 });
      }
      payload.updated_by = user.id;

      const allDefaults = await base44.asServiceRole.entities.StudentCardTemplate.filter({ isDefault: true }, '-updated_date', 100);
      const defaults = Array.isArray(allDefaults) ? allDefaults : [];
      const requestedId = typeof body?.template_id === 'string' ? body.template_id : '';
      const target = (requestedId && defaults.find((r: any) => r.id === requestedId)) || defaults[0] || null;

      let saved;
      if (target) {
        saved = await base44.asServiceRole.entities.StudentCardTemplate.update(target.id, payload);
      } else {
        saved = await base44.asServiceRole.entities.StudentCardTemplate.create(payload);
      }
      const savedId = String(saved?.id || '');

      for (const row of defaults) {
        if (row.id !== savedId) {
          await base44.asServiceRole.entities.StudentCardTemplate.update(row.id, { isDefault: false });
        }
      }

      // create/update 성공 응답만 믿지 않고, 저장 직후 service-role read로 실제 커밋을 검증한다.
      const verifyRows = await base44.asServiceRole.entities.StudentCardTemplate.filter({ isDefault: true }, '-updated_date', 100);
      const verifyList = Array.isArray(verifyRows) ? verifyRows : [];
      const verified = savedId ? verifyList.find((r: any) => r.id === savedId) : null;
      if (!verified) {
        return Response.json({ ok: false, error: 'save_verification_failed' }, { status: 500 });
      }
      return Response.json({ ok: true, template: verified });
    }

    return Response.json({ ok: false, error: 'invalid_action' }, { status: 400 });
  } catch (error) {
    return Response.json({ ok: false, error: (error as Error).message }, { status: 500 });
  }
}