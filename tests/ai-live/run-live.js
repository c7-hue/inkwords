/* eslint-disable */
// AI 真机联调（一次性脚本，会产生真实的模型调用费用，日常回归不要跑）
// 路径：本脚本 → Node 后端 /ai/chat|/ai/chat-stream → ai-service(3002) → 真实大模型
// 覆盖三条链路：RAG 检索问答 / 创作类直答(rag:false) / SSE 流式
// 结果写入 tests/ai-live/record-<时间戳>.md
const path = require('path');
const fs = require('fs');
const helpers = require('../../backend/test/helpers.js');

const BASE = helpers.BASE;

async function chat(token, body) {
  const t0 = Date.now();
  const res = await fetch(BASE + '/ai/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { ms: Date.now() - t0, status: res.status, json };
}

async function chatStream(token, body) {
  const t0 = Date.now();
  const res = await fetch(BASE + '/ai/chat-stream', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  const events = text.split('\n').filter((l) => l.startsWith('data:')).length;
  const done = /"done"\s*:\s*true|event:\s*done/.test(text);
  return { ms: Date.now() - t0, status: res.status, events, done, text };
}

(async () => {
  await helpers.ready;
  const user = await helpers.registerUser('ailive');
  const rows = [];
  try {
    // Q1：RAG 检索问答（问题命中站内已索引文章）
    const q1 = await chat(user.token, { message: '平台上那篇讲毕设架构图的笔记，作者是怎么从一句话走到架构图的？', rag: true });
    rows.push({
      用例: 'RAG 检索问答', 问题: '平台上那篇讲毕设架构图的笔记，作者是怎么从一句话走到架构图的？',
      耗时ms: q1.ms, 走了RAG: q1.json.rag !== false,
      来源数: (q1.json.sources || q1.json.data && q1.json.data.sources || []).length,
      回答摘录: String(q1.json.response || q1.json.data && q1.json.data.response || JSON.stringify(q1.json)).slice(0, 300),
    });

    // Q2：创作类请求（应跳过 RAG，直连大模型）
    const q2 = await chat(user.token, { message: '帮我想 3 个关于「秋天的第一场雨」的图文笔记标题', rag: false });
    rows.push({
      用例: '创作类直答', 问题: '帮我想 3 个关于「秋天的第一场雨」的图文笔记标题',
      耗时ms: q2.ms, 走了RAG: q2.json.rag !== false,
      来源数: 0,
      回答摘录: String(q2.json.response || q2.json.data && q2.json.data.response || JSON.stringify(q2.json)).slice(0, 300),
    });

    // Q3：SSE 流式问答
    const q3 = await chatStream(user.token, { message: '用一句话介绍墨语平台', rag: true });
    rows.push({
      用例: 'SSE 流式问答', 问题: '用一句话介绍墨语平台',
      耗时ms: q3.ms, 走了RAG: true,
      来源数: '事件流 ' + q3.events + ' 条',
      回答摘录: (q3.done ? '流式正常结束；' : '未见 done 标记；') + q3.text.replace(/\s+/g, ' ').slice(0, 220),
    });
  } finally {
    await helpers.purgeUser(user.id);
    await helpers.close();
  }

  const at = new Date();
  const stamp = at.toISOString().slice(0, 16).replace('T', '_').replace(/:/g, '');
  const file = path.join(__dirname, 'record-' + stamp + '.md');
  const md = ['# AI 功能真机联调记录', '',
    '- 时间：' + at.toLocaleString('zh-CN'),
    '- 链路：脚本 → Node 后端 /ai/chat(/stream) → ai-service(RAG) → 真实大模型（产生真实调用费用）',
    '- 说明：自动化回归里的 AI 用例全部是 mock；本记录为真机抽样验证', '',
    '| 用例 | 问题 | 耗时(ms) | 走RAG | 来源/事件 |', '| --- | --- | ---: | --- | --- |',
    ...rows.map((r) => '| ' + r.用例 + ' | ' + r.问题 + ' | ' + r.耗时ms + ' | ' + r.走了RAG + ' | ' + r.来源数 + ' |'),
    '', '## 回答摘录', '',
    ...rows.map((r) => '### ' + r.用例 + '\n\n' + r.回答摘录 + '\n'), '',
  ].join('\n');
  fs.writeFileSync(file, md);
  console.log(md);
  console.log('记录已写入 ' + file);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
