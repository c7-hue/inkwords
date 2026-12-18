/* eslint-disable */
// 稳定性（浸泡）测试：50 并发持续压 10 分钟，期间每 10 秒采样后端进程内存
// 判断标准：内存曲线应在初期上升后进入平台期；持续单调上涨 = 内存泄漏嫌疑
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const autocannon = require('autocannon');
const helpers = require('../../backend/test/helpers.js');

const DURATION_S = 600;
const SAMPLE_EVERY_MS = 10000;

const backendPid = () => {
  const out = execSync('netstat -ano | findstr :3001 | findstr LISTENING').toString();
  const m = out.trim().split(/\r?\n/)[0].match(/(\d+)\s*$/);
  return m ? Number(m[1]) : null;
};
const rssMB = (pid) => {
  const out = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`).toString();
  const m = out.match(/"([\d.,]+) K"/);
  return m ? Math.round(parseFloat(m[1].replace(/[",]/g, '')) / 1024) : null;
};

(async () => {
  await helpers.ready;
  const user = await helpers.registerUser('soak');
  const pid = backendPid();
  if (!pid) { console.error('找不到 3001 端口的后端进程'); process.exit(1); }
  console.log('后端 PID=' + pid + '，初始内存 ' + rssMB(pid) + 'MB，开始浸泡 ' + DURATION_S + 's ...');

  const samples = [];
  const sampler = setInterval(() => {
    const mb = rssMB(pid);
    if (mb != null) samples.push({ t: new Date().toISOString().slice(11, 19), mb });
  }, SAMPLE_EVERY_MS);

  const result = await new Promise((resolve, reject) => {
    autocannon({
      url: helpers.BASE + '/feed', connections: 50, duration: DURATION_S, method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + user.token },
      body: JSON.stringify({ tab: 'recommend', nowPage: 1, pageSize: 10 }),
    }, (err, r) => (err ? reject(err) : resolve(r)));
  });
  clearInterval(sampler);
  await helpers.purgeUser(user.id);
  await helpers.close();

  const mbs = samples.map((s) => s.mb);
  const report = {
    起始MB: mbs[0], 结束MB: mbs[mbs.length - 1], 峰值MB: Math.max(...mbs),
    总请求: result.requests.total, 平均RPS: Math.round(result.requests.average),
    错误: result.errors + result.non2xx, 超时: result.timeouts,
  };
  console.log('浸泡结果:', JSON.stringify(report, null, 2));
  console.log('内存曲线:');
  for (const s of samples) console.log('  ' + s.t + '  ' + s.mb + 'MB ' + '#'.repeat(Math.round(s.mb / 20)));

  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(/:/g, '');
  const dir = path.join(__dirname, 'results', stamp + '_soak');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'soak.json'), JSON.stringify({ report, samples }, null, 2));
  console.log('已写入 ' + dir);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
