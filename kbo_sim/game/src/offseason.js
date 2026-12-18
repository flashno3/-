/* KBO 감독 모드 오프시즌 + 트레이드 (로더)
 * 성장·노화·은퇴 → 계약 만료/재계약 → 신인 드래프트 → FA 시장 → 새 시즌. 트레이드는 시즌 중(마감 전)과 오프시즌에 가능.
 * 구현은 도메인별 off_*.js 로 분할(원본 순서 그대로 — 뒤에 정의된 함수가 앞의 것을 덮어쓰는 구조라 로드 순서 유지 필수).
 * 공용 상수·헬퍼는 off_common.js(LG.OFFC). 브라우저 빌드는 build_game.py 가 같은 순서로 이어 붙인다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    factory(require('./league.js'), require('../../web/src/engine.js'));
    for (const f of ['off_common', 'off_growth', 'off_rookies', 'off_contract', 'off_draft', 'off_fa', 'off_rules', 'off_events', 'off_goals', 'off_advance', 'off_rival', 'off_season', 'off_finance', 'off_injury', 'off_salary', 'club_history','arcs','arcs2','arcs3','legends','ceremony','allstar','aiworld','unrest', 'drama', 'military', 'moments', 'intl', 'decide', 'mgrseat', 'lgnews', 'clutch', 'wear', 'gameday', 'stakes', 'pbp', 'restpol']) require('./' + f + '.js');
    require('./negotiate.js'); require('./world.js'); require('./training.js'); require('./scout.js'); require('./invest.js'); require('./career.js'); require('./feud.js'); require('./foreigncap.js'); require('./gm.js'); require('./records.js'); require('./saber.js'); require('./postrain.js'); require('./history.js'); require('./identity.js'); require('./rebuild.js'); require('./era.js'); require('./profile.js'); require('./budget.js'); require('./ops.js'); require('./stadium.js'); require('./funding.js'); require('./aiinvest.js'); require('./fbid.js'); require('./fans.js'); require('./annals.js'); require('./color.js'); require('./abroad.js'); require('./lineage.js'); require('./press.js'); require('./duel.js'); require('./trade_talk.js'); require('./depth.js'); require('./region.js'); require('./calendar.js'); require('./oppscout.js'); require('./retirees.js'); require('./mreport.js'); require('./hierarchy.js'); require('./draft2.js'); require('./mgrcontract.js'); require('./rumors.js'); require('./staffmtg.js'); require('./rain.js'); require('./story.js'); require('./memory.js'); require('./lgstory.js'); require('./decflow.js'); require('./sharp.js'); require('./mgrbg.js'); require('./sns.js');   // career 는 world.js(평판·도전 과제)를 감싸므로 맨 뒤
  } else factory(root.KBOLeague, root.KBOEngine);
})(typeof self !== 'undefined' ? self : this, function (LG, Engine) { 'use strict'; });
