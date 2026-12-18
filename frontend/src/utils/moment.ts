// 补零：小于 10 的月/日/时/分/秒前补 0
// （原先写的是 Number('0' + M)，'01' 转成数字又变回 1，等于没补）
export const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`)

//时间YYYY.MM.DD
export const moment = (date: Date) => {
  var d = new Date(date);
  var Y = d.getFullYear();
  var M = d.getMonth() + 1;
  var D = d.getDate();
  var times = Y + '.' + pad2(M) + '.' + pad2(D);
  return times;
}

// 详细时间
export const momentl = (date: string | number | Date) => {
  var time;
  var d = new Date(date);
  var n = new Date();
  // 获取时间戳
  var dd = d.getTime();
  var h = d.getHours();
  var m = d.getMinutes();
  var Y = d.getFullYear();
  var M = d.getMonth() + 1;
  var D = d.getDate();
  // 现在时间
  var nn = n.getTime();
  var YY = n.getFullYear();
  var MM = n.getMonth() + 1;
  var DD = n.getDate();

  if ((nn - dd) < 120 * 1000) {
    time = '刚刚';
    return time;
  } else if (120 * 1000 < (nn - dd) && (nn - dd) <= 60 * 60 * 1000) {
    time = Math.ceil((nn - dd) / 60 / 1000) + '分钟前';
    return time;
  } else if (60 * 60 * 1000 < (nn - dd) && D == DD && M == MM && Y == YY) {
    time = h + ':' + pad2(m);
    return time;
  } else if (Y == YY) {
    time = pad2(M) + '/' + pad2(D) + ' ' + pad2(h) + ':' + pad2(m);
    return time;
  } else {
    time = Y + '/' + pad2(M) + '/' + pad2(D) + ' ' + pad2(h) + ':' + pad2(m);
    return time;
  }
}

// 相对时间（设计稿「3 天前」样式）：1 分钟内「刚刚」→ N 分钟前 → N 小时前 → N 天前，超过 30 天回落到 YYYY.MM.DD
export const momentRel = (date: string | number | Date) => {
  const d = new Date(date);
  const diff = Date.now() - d.getTime();
  if (isNaN(d.getTime())) return '';
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return Math.max(1, Math.floor(diff / 60000)) + ' 分钟前';
  if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
  if (diff < 30 * 24 * 60 * 60 * 1000) return Math.floor(diff / 86400000) + ' 天前';
  return moment(d);
}

// 时间 hh:mm:ss
export const times = (date: string | number | Date) => {
  var d = new Date(date);
  var h = d.getHours();
  var m = d.getMinutes();
  var s = d.getSeconds();

  var moment = pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  return moment;
};

// 返回 YYYY-MM-DD
export const momentd = (date: Date) => {
  var d = new Date(date);
  var Y = d.getFullYear();
  var M = d.getMonth() + 1;
  var D = d.getDate();

  var times = Y + '-' + pad2(M) + '-' + pad2(D);
  return times;
}
