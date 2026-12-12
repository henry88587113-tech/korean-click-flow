import { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Download, FileDown, Loader2, Save, RotateCcw } from 'lucide-react';
import { resolveCertificateFlagUrl } from '@/lib/certificateCountryFlags';

// 말문클릭 세로 수료증(450x642) 합성 좌표. 배경 이미지(메달·영문 제목·본문·기관명·직인·로고)는 수정하지 않는다.
// level: 금색 메달 중심(84,70) 기준 중앙 정렬. title: 한글 큰 제목 "수료증"(상단 중앙, 영문 제목 위).
// issueDate: 본문(y363-420)과 기관명(y458-491) 사이 빈 공간(y~445)에 중앙 정렬 — 겹침 방지.
// qr: 우측 하단 빈 공간. qrLabel: QR 아래 "진위 확인".
const DEFAULT_COORDS={
 level:{x:.187,y:.109,fontSize:.034,align:'center',maxW:85},
 title:{x:.50,y:.152,fontSize:.042,align:'center',maxW:300},
 number:{x:.17,y:.295,fontSize:.018,align:'left',maxW:300}, affiliation:{x:.17,y:.335,fontSize:.018,align:'left',maxW:300},
 name:{x:.17,y:.375,fontSize:.021,align:'left',maxW:300}, nationality:{x:.17,y:.415,fontSize:.018,align:'left',maxW:300},
 course:{x:.17,y:.455,fontSize:.018,align:'left',maxW:300}, period:{x:.17,y:.495,fontSize:.018,align:'left',maxW:300},
 flag:{x:.70,y:.34,w:.20,h:.10},
 issueDate:{x:.50,y:.688,fontSize:.020,align:'center',maxW:300},
 qr:{x:.72,y:.795,size:.18}, qrLabel:{x:.81,y:.936,fontSize:.013,align:'center',maxW:120}
};
const SAMPLE={title:'수료증',level:'중급 2',number:'KCL-26-B-0001',affiliation:'코리언클릭 국제교육원',name:'SUNG HUN KANG',country:'MYANMAR',course:'말문클릭 한국어 중급 2',period:'2026. 01. 01 ~ 2026. 06. 30',issueDate:'2026년 12월 30일',verifyCode:'SAMPLE-CERT-001'};
const readImageSize=(file)=>new Promise((resolve,reject)=>{const u=URL.createObjectURL(file);const i=new Image();i.onload=()=>{resolve({w:i.naturalWidth,h:i.naturalHeight});URL.revokeObjectURL(u)};i.onerror=reject;i.src=u});
const qrImgUrl=(code)=>`https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=0&data=${encodeURIComponent(`https://malmoonclick.com/verify/certificate/${code}`)}`;

const normalizeSavedCoords=(value)=>{
 const next={...DEFAULT_COORDS,...(value||{})};
 // 구버전 기본 좌표를 사용 중인 템플릿만 새 권장 배치(하단 우측)로 안전하게 이동한다.
 if(Math.abs(Number(next.title?.y)-.172)<.0001) next.title={...next.title,y:.152};
 const qx=Number(next.qr?.x),qy=Number(next.qr?.y);
 const isV1Qr=Math.abs(qx-.80)<.0001&&Math.abs(qy-.78)<.0001;
 const isPrevQr=Math.abs(qx-.79)<.0001&&Math.abs(qy-.455)<.0001;
 if(isV1Qr||isPrevQr) next.qr={...next.qr,x:.72,y:.795,size:.18};
 const lx=Number(next.qrLabel?.x),ly=Number(next.qrLabel?.y);
 const isV1Lbl=Math.abs(lx-.86)<.0001&&Math.abs(ly-.885)<.0001;
 const isPrevLbl=Math.abs(lx-.8425)<.0001&&Math.abs(ly-.548)<.0001;
 if(isV1Lbl||isPrevLbl) next.qrLabel={...next.qrLabel,x:.81,y:.936};
 return next;
};

export default function SampleCertificateGenerator({open,onOpenChange,onSaved}){
 const {toast}=useToast(); const canvasRef=useRef(null);
 const [template,setTemplate]=useState(null); const [file,setFile]=useState(null); const [previewUrl,setPreviewUrl]=useState('');
 const [coords,setCoords]=useState(DEFAULT_COORDS); const [sample,setSample]=useState(SAMPLE); const [saving,setSaving]=useState(false);
 useEffect(()=>{if(!open)return;(async()=>{const list=await base44.entities.CertificateTemplate.filter({isDefault:true},'-created_date',20).catch(()=>[]);const t=(Array.isArray(list)?list:[])[0]||null;setTemplate(t);setPreviewUrl(t?.fileUrl||'');try{setCoords(normalizeSavedCoords(t?.coordinatesJson?JSON.parse(t.coordinatesJson):DEFAULT_COORDS))}catch{setCoords(DEFAULT_COORDS)}})()},[open]);
 useEffect(()=>{if(!open)return; draw()},[open,previewUrl,coords,sample]);
 const flagUrl=useMemo(()=>resolveCertificateFlagUrl(sample.country,''),[sample.country]);
 const loadImg=(src)=>new Promise((res,rej)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=rej;i.src=src});

 async function draw(scale=1){
  const c=canvasRef.current;if(!c)return;c.width=450*scale;c.height=642*scale;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  if(previewUrl){try{x.drawImage(await loadImg(previewUrl),0,0,c.width,c.height)}catch{}}
  // 자동 글자 축소: 측정 폭이 maxW 초과 시 폰트 축소(최소 9px). 긴 소속·과정·이름·등급 모두 대응.
  const put=(cfg,text,color='#7b0d24',weight=700)=>{
   if(!cfg||text==null)return;
   const maxW=cfg.maxW?cfg.maxW*scale:c.width*0.6;
   let size=Math.max(9,(cfg.fontSize||.02)*c.height);
   x.textAlign=cfg.align||'left';x.textBaseline='middle';
   x.font=`${weight} ${size}px Arial,'Noto Sans KR',sans-serif`;
   let w=x.measureText(String(text)).width;
   while(w>maxW&&size>9){size-=1;x.font=`${weight} ${size}px Arial,'Noto Sans KR',sans-serif`;w=x.measureText(String(text)).width;}
   x.fillStyle=color;x.fillText(String(text),cfg.x*c.width,cfg.y*c.height);
  };
  // 한글 제목 "수료증" — 상단 중앙, 진한 적색, 굵게(영문 제목 위)
  if(coords.title)put(coords.title,sample.title,'#7b0d24',800);
  // 메달 내 등급 — 메달 중심 기준 수평·수직 중앙 정렬
  put(coords.level,sample.level,'#16120b',700);
  // 학생 정보(좌측 라벨)
  put(coords.number,`등록번호: ${sample.number}`);
  put(coords.affiliation,`소    속: ${sample.affiliation}`);
  put(coords.name,`성    명: ${sample.name}`);
  put(coords.nationality,`국    적: ${sample.country}`);
  put(coords.course,`교육과정: ${sample.course}`);
  put(coords.period,`교육기간: ${sample.period}`);
  // 발급일 — 본문과 분리, 중앙 정렬(본문·기관명과 겹침 없음)
  put(coords.issueDate,sample.issueDate,'#7b0d24',700);
  // 국가 국기(우측 중간)
  if(flagUrl&&coords.flag){try{const f=await loadImg(flagUrl);x.drawImage(f,coords.flag.x*c.width,coords.flag.y*c.height,coords.flag.w*c.width,coords.flag.h*c.height)}catch{}}
  // QR 코드(우측 하단) — 샘플은 SAMPLE-CERT-001 검증 URL. 로드 실패 시 QR 자리만 비움(전체 렌더링 유지)
  if(coords.qr){try{const q=await loadImg(qrImgUrl(sample.verifyCode));const qs=coords.qr.size*Math.min(c.width,c.height);const qx=coords.qr.x*c.width,qy=coords.qr.y*c.height,pad=qs*0.12;x.fillStyle='#fff';x.fillRect(qx-pad,qy-pad,qs+pad*2,qs+pad*2);x.drawImage(q,qx,qy,qs,qs)}catch{}}
  // "진위 확인" 라벨(QR 아래)
  if(coords.qrLabel)put(coords.qrLabel,'진위 확인','#7b0d24',700);
 }

 async function exportPng(){
  try{
   await draw(3);
   const c=canvasRef.current;if(!c)throw new Error('canvas_not_ready');
   const a=document.createElement('a');
   a.href=c.toDataURL('image/png');
   a.download=`MalmoonClick_Certificate_Sample_${String(sample.level||'certificate').replace(/\s+/g,'_')}.png`;
   a.click();
  }catch(e){toast({title:'PNG 다운로드 실패',description:e?.message||'다시 시도해 주세요.',variant:'destructive'})}
 }
 async function exportPdf(){
  try{
   await draw(3);
   const c=canvasRef.current;if(!c)throw new Error('canvas_not_ready');
   const {default:jsPDF}=await import('@/lib/lazyCdn').then((m)=>m.loadJsPDF().then((f)=>({default:f})));
   const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
   const pw=pdf.internal.pageSize.getWidth(),ph=pdf.internal.pageSize.getHeight();
   const ratio=c.height/c.width;let dw=pw,dh=pw*ratio;if(dh>ph){dh=ph;dw=ph/ratio}
   pdf.addImage(c.toDataURL('image/png'),'PNG',(pw-dw)/2,(ph-dh)/2,dw,dh);
   pdf.save(`MalmoonClick_Certificate_Sample_${String(sample.level||'certificate').replace(/\s+/g,'_')}.pdf`);
  }catch(e){toast({title:'PDF 다운로드 실패',description:e?.message||'다시 시도해 주세요.',variant:'destructive'})}
 }

 async function choose(e){const f=e.target.files?.[0];if(!f)return;setFile(f);setPreviewUrl(URL.createObjectURL(f));const s=await readImageSize(f);if(s.h>s.w){/* portrait expected */}}
 async function save(){if(!previewUrl){toast({title:'수료증 배경 템플릿을 선택해 주세요.'});return}setSaving(true);try{let fileUrl=template?.fileUrl||'';let fileType=template?.fileType||'png';if(file){const r=await base44.integrations.Core.UploadFile({file});fileUrl=r?.file_url||r?.data?.file_url;if(!fileUrl)throw new Error('upload_failed');fileType=(file.type.includes('jpeg')?'jpeg':file.type.includes('png')?'png':'jpg')}
 const payload={name:template?.name||'말문클릭 공식 수료증 기본 템플릿',courseName:template?.courseName||'말문클릭 한국어 교육과정',language:'ko',orientation:'portrait',fileUrl,fileType,fileWidth:450,fileHeight:642,status:'active',isDefault:true,coordinatesJson:JSON.stringify(coords),completionLevel:sample.level,affiliationLabel:sample.affiliation,educationPeriodLabel:sample.period,schema_version:2};
 const all=await base44.entities.CertificateTemplate.filter({},'-created_date',200).catch(()=>[]);for(const t of (Array.isArray(all)?all:[])){if(t.isDefault&&t.id!==template?.id)await base44.entities.CertificateTemplate.update(t.id,{isDefault:false})}
 let saved;if(template?.id)saved=await base44.entities.CertificateTemplate.update(template.id,payload);else saved=await base44.entities.CertificateTemplate.create(payload);setTemplate(saved||{...template,...payload});setFile(null);toast({title:'수료증 기본 템플릿이 저장되었습니다.',description:'앞으로 배경과 좌표를 다시 업로드할 필요가 없습니다.'});onSaved?.();onOpenChange(false)}catch(e){toast({title:'저장 실패',description:e.message,variant:'destructive'})}finally{setSaving(false)}}
 const setS=(k,v)=>setSample(s=>({...s,[k]:v}));
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-6xl"><DialogHeader><DialogTitle>샘플 수료증 만들기</DialogTitle></DialogHeader>
 <div className="grid gap-5 lg:grid-cols-[390px_1fr]"><div className="space-y-4"><div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-700">배경 템플릿은 한 번만 저장합니다. 실제 학생은 이름·국가·과정 정보만 자동 적용받습니다. 한글 제목·발급일·QR 좌표는 저장 후 재오픈해도 유지됩니다.</div>
 <div><Label>빈 수료증 배경 템플릿</Label><input type="file" accept="image/png,image/jpeg" onChange={choose} className="mt-1 block w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-white"/></div>
 <div className="grid grid-cols-2 gap-3">{Object.entries({title:'한글 제목',level:'등급',number:'등록번호',affiliation:'소속',name:'영문 이름',country:'국가',course:'교육과정',period:'교육기간',issueDate:'발급일',verifyCode:'검증코드'}).map(([k,l])=><div key={k} className={k==='course'||k==='period'?'col-span-2':''}><Label>{l}</Label><Input value={sample[k]} onChange={e=>setS(k,e.target.value)}/></div>)}</div>
 <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">좌표 미세 조정</summary><div className="mt-3 grid grid-cols-2 gap-2 text-xs">{['level','title','number','affiliation','name','nationality','course','period','issueDate','qrLabel'].map(k=><div key={k} className="rounded-lg bg-slate-50 p-2"><div className="mb-1 font-medium">{k}</div><div className="grid grid-cols-2 gap-1"><Input type="number" step="0.005" value={coords[k]?.x||0} onChange={e=>setCoords(c=>({...c,[k]:{...c[k],x:Number(e.target.value)}}))}/><Input type="number" step="0.005" value={coords[k]?.y||0} onChange={e=>setCoords(c=>({...c,[k]:{...c[k],y:Number(e.target.value)}}))}/></div></div>)}</div></details>
 <Button variant="outline" onClick={()=>setCoords(DEFAULT_COORDS)}><RotateCcw className="mr-1 h-4 w-4"/>기본 좌표로 되돌리기</Button></div>
 <div><div className="mb-2 text-sm font-semibold">실시간 미리보기</div><div className="mx-auto max-w-[450px] overflow-hidden rounded-xl border bg-white shadow"><canvas ref={canvasRef} className="block w-full" style={{aspectRatio:'450 / 642'}}/></div></div></div>
 <DialogFooter className="flex flex-wrap gap-2 sm:justify-end"><Button variant="outline" onClick={exportPng} disabled={!previewUrl}><Download className="mr-1 h-4 w-4"/>샘플 PNG 다운로드</Button><Button variant="outline" onClick={exportPdf} disabled={!previewUrl}><FileDown className="mr-1 h-4 w-4"/>샘플 PDF 다운로드</Button><Button variant="outline" onClick={()=>onOpenChange(false)}>닫기</Button><Button onClick={save} disabled={saving} className="bg-blue-600 hover:bg-blue-700">{saving?<Loader2 className="mr-1 h-4 w-4 animate-spin"/>:<Save className="mr-1 h-4 w-4"/>}기본 템플릿 저장</Button></DialogFooter></DialogContent></Dialog>
}