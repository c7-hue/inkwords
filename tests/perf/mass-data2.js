/* eslint-disable */
// 大数据量 SQL 级测量：造 1 万笔记 + 5 万评论，直接给 SQL 掐秒表（绕开 HTTP 栈，信号更干净）
// 对比「现状 SQL（逐行 3 个相关子查询算热度）」vs「优化 SQL（派生表一次聚合）」
const helpers = require('../../backend/test/helpers.js');

const NOTE_COUNT = 10000;
const COMMENT_COUNT = 50000;
const BATCH = 1000;

const timeSql = async (label, sql, values, repeat = 3) => {
  const times = [];
  for (let i = 0; i < repeat; i++) {
    const t0 = process.hrtime.bigint();
    await helpers.query(sql, values);
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  times.sort((a, b) => a - b);
  console.log('  ' + label + '  中位 ' + times[1].toFixed(1) + 'ms');
  return times[1];
};

(async () => {
  await helpers.ready;
  const user = await helpers.registerUser('mass');
  const uid = user.id;
  const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

  try {
    console.log('造数中...');
    let firstId = 0;
    for (let b = 0; b < NOTE_COUNT / BATCH; b++) {
      const values = []; const params = [];
      for (let i = 0; i < BATCH; i++) {
        const n = b * BATCH + i;
        values.push("(?, ?, 0, 0, ?, ?, '', 1, 1, 1, ?, ?)");
        params.push('SEED-压测笔记' + n, '批量种子正文', '性能测试', '批量种子数据', uid, now());
      }
      const r = await helpers.query(
        'insert into article (title, content, subset_id, classify, label, introduce, cover, state, visibility, audit_status, author_id, moment) values '
        + values.join(','), params);
      if (b === 0) firstId = r.insertId;
    }
    for (let b = 0; b < COMMENT_COUNT / BATCH; b++) {
      const values = []; const params = [];
      for (let i = 0; i < BATCH; i++) {
        const noteId = firstId + (b * BATCH + i) % 1000;
        values.push('(?, ?, 0, ?, NULL, ?, ?)');
        params.push(String(uid), '批量', noteId, now(), 'SEED 评论 ' + (b * BATCH + i));
      }
      await helpers.query(
        'insert into `comment` (user_id, user_name, user_type, article_id, parent_id, moment, content) values ' + values.join(','), params);
    }
    console.log('造数完成。开始测量：');

    const where = "where a.classify=0 and a.state=1 and a.visibility=1 and a.audit_status=1";
    const select = `select a.id, a.title, a.introduce, a.cover, a.label, a.views, a.moment, a.author_id, u.nickname, u.avatar,
      (select count(*) from praise p where p.article_id=a.id) as praise_count,
      (select count(*) from favorites f where f.article_id=a.id) as fav_count,
      (select count(*) from comment c where c.article_id=a.id) as comment_count
      from article a left join users u on u.id = a.author_id`;

    // 现状（旧实现）：相关子查询逐行算热度再排序——2026-12-15 实测 1 万笔记下执行超 600 秒被手动终止，
    // 且持有的元数据锁堵死了后续所有连接。不再重复测量，直接记录该事实。
    const cur = Infinity;
    console.log('  现状推荐流第一页  >600000ms（上次实测超 600s 手动终止，不再重跑）');

    // 优化：派生表一次聚合
    const optSql = `select a.id, a.title, a.introduce, a.cover, a.label, a.views, a.moment, a.author_id, u.nickname, u.avatar,
        coalesce(pc.c,0) as praise_count, coalesce(fc.c,0) as fav_count, coalesce(cc.c,0) as comment_count
      from article a
      left join users u on u.id = a.author_id
      left join (select article_id, count(*) c from praise group by article_id) pc on pc.article_id = a.id
      left join (select article_id, count(*) c from favorites group by article_id) fc on fc.article_id = a.id
      left join (select article_id, count(*) c from comment group by article_id) cc on cc.article_id = a.id
      ${where}
      order by (coalesce(pc.c,0)*3 + coalesce(fc.c,0)*4 + coalesce(cc.c,0)*2) desc, a.id desc limit 0, 10`;
    const opt = await timeSql('优化推荐流第一页', optSql, []);

    const searchSql = `${select} ${where} and concat(a.title, a.introduce) like ? order by a.id desc limit 0, 10`;
    const search = await timeSql('关键词搜索（全表 LIKE）', searchSql, ['%SEED%']);

    console.log('\n| 查询 | 耗时(ms) |');
    console.log('| --- | ---: |');
    console.log('| 推荐流第一页（旧：逐行子查询） | >600000（手动终止） |');
    console.log('| 推荐流第一页（优化：派生表聚合） | ' + opt.toFixed(1) + ' |');
    console.log('| 关键词搜索 | ' + search.toFixed(1) + ' |');
  } finally {
    console.log('清理种子数据...');
    await helpers.query('delete from `comment` where user_id = ?', [String(uid)]);
    await helpers.query('delete from article where author_id = ?', [uid]);
    await helpers.purgeUser(uid);
    const leftN = await helpers.query('select count(*) c from article where title like ?', ['SEED-%']);
    const leftC = await helpers.query('select count(*) c from `comment` where content like ?', ['SEED 评论%']);
    console.log('残留：笔记 ' + leftN[0].c + ' / 评论 ' + leftC[0].c + '（应都为 0）');
    await helpers.close();
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
