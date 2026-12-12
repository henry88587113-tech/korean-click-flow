import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import process from "node:process";
import {
  buildGameSessionPayload,
  buildGameAnswerPayloads,
  buildLearningSessionPayload,
} from "@/lib/gameResultPayloadUtils";
import { makeBeginnerGameResult } from "./testHelpers";

/**
 * 1단계 B-3A-2 + B-3B (Atomic Cutover) — owner_user_id 저장 보안 테스트
 *
 * Production 데이터는 건드리지 않는다. 이 테스트는
 *  1) saveGameResult / saveRelayResult entry.ts 소스를 검증해
 *     세 종류 레코드 생성 시 service-role로 저장되고 owner_user_id = auth.me().id 가
 *     서버에서 고정되는지 (created_by_id는 SDK 식별자로 격리),
 *  2) 클라이언트 payload의 owner_user_id가 최종 payload에 유입되지 않는지,
 *  3) 중복 확인 READ가 소유자 스코프 dual-filter(legacy created_by_id + new owner_user_id)
 *     로 전환되었는지 확인한다.
 * 백엔드 entry.ts는 Deno 전용(npm:@base44/sdk)이라 vitest에서 직접 실행 불가 →
 * reviewRlsSecurity.test.jsx와 동일한 소스 미러링 방식을 사용한다.
 */

const ROOT = resolve(process.cwd());
const SAVE_GAME_RESULT_PATH = join(ROOT, "base44", "functions", "saveGameResult", "entry.ts");
const SAVE_RELAY_RESULT_PATH = join(ROOT, "base44", "functions", "saveRelayResult", "entry.ts");

const saveGameResultSrc = readFileSync(SAVE_GAME_RESULT_PATH, "utf-8");
const saveRelayResultSrc = readFileSync(SAVE_RELAY_RESULT_PATH, "utf-8");

describe("saveGameResult owner_user_id 서버 고정 (소스 미러링)", () => {
  it("A. GameSession 생성 시 owner_user_id = user.id", () => {
    expect(saveGameResultSrc).toMatch(
      /GameSession\.create\(\{[\s\S]*?\.\.\.sessionPayload,[\s\S]*?owner_user_id:\s*user\.id,[\s\S]*?\}\)/
    );
  });

  it("B. LearningSession 생성 시 owner_user_id = user.id", () => {
    expect(saveGameResultSrc).toMatch(
      /LearningSession\.create\(\{[\s\S]*?\.\.\.learningPayload,[\s\S]*?owner_user_id:\s*user\.id,[\s\S]*?\}\)/
    );
  });

  it("C/D. GameAnswer 생성(누락 보완 경로 포함) 시 owner_user_id = user.id", () => {
    expect(saveGameResultSrc).toMatch(
      /GameAnswer\.bulkCreate\(\s*missingPayloads\.map\(\(p: any\) => \(\{ \.\.\.p, owner_user_id: user\.id \}\)\)/
    );
    // 기존 누락 판정 로직(existingIndexes)은 수정되지 않음
    expect(saveGameResultSrc).toContain("existingIndexes");
  });

  it("F. 클라이언트 payload의 owner_user_id는 어디서도 읽히지 않음", () => {
    expect(saveGameResultSrc).not.toContain("payload.owner_user_id");
    expect(saveGameResultSrc).not.toContain("payload.user_id");
    expect(saveGameResultSrc).not.toContain("payload.created_by_id");
  });

  it("G. created_by_id 직접 기록 없음 (service-role 저장으로 SDK 식별자 격리)", () => {
    expect(saveGameResultSrc).not.toMatch(/created_by_id\s*:/);
  });

  it("H. B-3B — 세 종류 레코드 저장이 service-role로 전환됨", () => {
    expect(saveGameResultSrc).toContain("asServiceRole.entities.GameSession.create");
    expect(saveGameResultSrc).toContain("asServiceRole.entities.GameAnswer.bulkCreate");
    expect(saveGameResultSrc).toContain("asServiceRole.entities.LearningSession.create");
  });

  it("I. B-3B — 중복 확인 READ가 소유자 스코프 dual-filter로 전환됨", () => {
    // user-token 전체 조회 기반 중복 검사는 RLS(admin-only read)로 실패할 수 있으므로 금지
    expect(saveGameResultSrc).not.toMatch(/base44\.entities\.(LearningSession|GameSession|GameAnswer)\.filter/);
    expect(saveGameResultSrc).toContain("filterByOwner");
  });
});

describe("saveRelayResult owner_user_id 서버 고정 (소스 미러링)", () => {
  it("E. LearningSession 생성 시 owner_user_id = user.id", () => {
    expect(saveRelayResultSrc).toMatch(/owner_user_id: user\.id/);
  });

  it("F. 클라이언트 payload의 owner_user_id는 어디서도 읽히지 않음", () => {
    expect(saveRelayResultSrc).not.toContain("body?.owner_user_id");
    expect(saveRelayResultSrc).not.toContain("body.owner_user_id");
    expect(saveRelayResultSrc).not.toContain("body?.created_by_id");
    expect(saveRelayResultSrc).not.toContain("body?.user_id");
  });

  it("G. created_by_id 직접 기록 없음 (service-role 저장으로 SDK 식별자 격리)", () => {
    expect(saveRelayResultSrc).not.toMatch(/created_by_id\s*:/);
  });

  it("H. B-3B — service-role 저장 + dual-filter 중복 검사", () => {
    expect(saveRelayResultSrc).toContain("asServiceRole.entities.LearningSession.create");
    expect(saveRelayResultSrc).toContain("filterByOwner");
    expect(saveRelayResultSrc).toContain("ranking_eligible: false");
  });
});

// ── 클라이언트 payload 위조 방지 (기능 레이어) ─────────────────
describe("클라이언트 owner_user_id 위조는 payload에 유입되지 않음", () => {
  const gameData = { ...makeBeginnerGameResult(), owner_user_id: "victim-user" };

  it("GameSession payload에 owner_user_id 없음", () => {
    const payload = buildGameSessionPayload(gameData);
    expect(payload.owner_user_id).toBeUndefined();
  });

  it("LearningSession payload에 owner_user_id 없음", () => {
    const payload = buildLearningSessionPayload(gameData, true);
    expect(payload.owner_user_id).toBeUndefined();
  });

  it("GameAnswer payload들에 owner_user_id 없음", () => {
    const payloads = buildGameAnswerPayloads("session_owner_test", gameData);
    expect(payloads.length).toBeGreaterThan(0);
    for (const p of payloads) {
      expect(p.owner_user_id).toBeUndefined();
    }
  });
});