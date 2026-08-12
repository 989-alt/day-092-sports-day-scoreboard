const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.clear();
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
});

test('빈 상태에서는 팀 등록 안내 메시지가 보인다', async ({ page }) => {
  await expect(page.getByTestId('team-grid-empty')).toBeVisible();
});

test('팀을 추가하면 전광판 카드에 이름과 0점이 표시된다', async ({ page }) => {
  const team = await page.evaluate(() => window.__addTeam({ name: '청팀', color: '#2F80FF' }));
  await expect(page.getByTestId(`team-card-${team.id}`)).toBeVisible();
  await expect(page.getByTestId(`team-score-${team.id}`)).toHaveText('0');
});

test('점수를 기록하면 해당 팀 총점이 즉시 반영된다', async ({ page }) => {
  const state = await page.evaluate(() => {
    const team = window.__addTeam({ name: '백팀', color: '#F1F5F9' });
    const event = window.__addEvent('이어달리기');
    window.__addRecord(event.id, team.id, 10);
    return { team, event };
  });
  await expect(page.getByTestId(`team-score-${state.team.id}`)).toHaveText('10');
  await expect(page.getByTestId('record-empty')).toBeHidden();
});

test('여러 기록의 합산 점수가 정확히 계산된다', async ({ page }) => {
  const teamId = await page.evaluate(() => {
    const team = window.__addTeam({ name: '청팀' });
    const event = window.__addEvent('줄다리기');
    window.__addRecord(event.id, team.id, 10);
    window.__addRecord(event.id, team.id, 7);
    window.__addRecord(event.id, team.id, 5);
    return team.id;
  });
  await expect(page.getByTestId(`team-score-${teamId}`)).toHaveText('22');
  const state = await page.evaluate(() => window.__getState());
  expect(state.teams.find((t) => t.id === teamId).total).toBe(22);
});

test('총점이 더 높은 팀이 1위로 정렬되고 강조된다', async ({ page }) => {
  const ids = await page.evaluate(() => {
    const a = window.__addTeam({ name: 'A팀' });
    const b = window.__addTeam({ name: 'B팀' });
    const event = window.__addEvent('박터뜨리기');
    window.__addRecord(event.id, a.id, 5);
    window.__addRecord(event.id, b.id, 20);
    return { aId: a.id, bId: b.id };
  });
  const card = page.getByTestId(`team-card-${ids.bId}`);
  await expect(card).toHaveClass(/rank-1/);
  await expect(page.getByTestId(`rank-badge-${ids.bId}`)).toHaveText('1위');
  await expect(page.getByTestId(`rank-badge-${ids.aId}`)).toHaveText('2위');
});

test('기록을 삭제하면 팀 총점이 다시 줄어든다', async ({ page }) => {
  const ctx = await page.evaluate(() => {
    const team = window.__addTeam({ name: '청팀' });
    const event = window.__addEvent('계주');
    const rec = window.__addRecord(event.id, team.id, 15);
    return { teamId: team.id, recordId: rec.id };
  });
  await expect(page.getByTestId(`team-score-${ctx.teamId}`)).toHaveText('15');
  await page.evaluate((id) => window.__deleteRecord(id), ctx.recordId);
  await expect(page.getByTestId(`team-score-${ctx.teamId}`)).toHaveText('0');
});

test('전체 초기화 시 팀/종목/기록이 모두 사라진다', async ({ page }) => {
  await page.evaluate(() => {
    const team = window.__addTeam({ name: '청팀' });
    const event = window.__addEvent('이어달리기');
    window.__addRecord(event.id, team.id, 10);
  });
  await expect(page.getByTestId('team-grid-empty')).toHaveCount(0);
  await page.evaluate(() => window.__resetAll());
  await expect(page.getByTestId('team-grid-empty')).toBeVisible();
  const state = await page.evaluate(() => window.__getState());
  expect(state.teams.length).toBe(0);
  expect(state.events.length).toBe(0);
  expect(state.records.length).toBe(0);
});

test('새로고침 없이 새 페이지를 열어도 localStorage 데이터가 유지된다', async ({ page, context }) => {
  await page.evaluate(() => {
    const team = window.__addTeam({ name: '영속팀', color: '#F97316' });
    const event = window.__addEvent('공굴리기');
    window.__addRecord(event.id, team.id, 12);
  });

  const page2 = await context.newPage();
  await page2.goto('/');
  await page2.waitForLoadState('networkidle');
  const state = await page2.evaluate(() => window.__getState());
  expect(state.teams.length).toBe(1);
  expect(state.teams[0].name).toBe('영속팀');
  expect(state.teams[0].total).toBe(12);
  await page2.close();
});

test('시상식 화면을 열면 1위 팀 이름이 표시되고 닫기로 다시 숨길 수 있다', async ({ page }) => {
  await page.evaluate(() => {
    const a = window.__addTeam({ name: '우승팀' });
    const b = window.__addTeam({ name: '2등팀' });
    const event = window.__addEvent('결승전');
    window.__addRecord(event.id, a.id, 30);
    window.__addRecord(event.id, b.id, 10);
  });
  await page.evaluate(() => window.__showAward());
  await expect(page.getByTestId('award-overlay')).toBeVisible();
  await expect(page.getByTestId('award-team-name')).toHaveText('우승팀');
  await page.getByTestId('award-close-btn').click();
  await expect(page.getByTestId('award-overlay')).toBeHidden();
});
