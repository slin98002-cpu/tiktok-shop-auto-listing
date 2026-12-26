// 在妙手「图片管理」页面（/picture/index）的浏览器控制台或 AI 浏览器工具里运行。
// 按文件名关键字查图片空间，返回每张图的标题、宽高、图片地址。
// 用法：await msSearchPictures('US7_1226_A100')
async function msSearchPictures(keyword, pageSize = 40) {
  const res = await fetch('/api/picture/picture/searchPictures', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'},
    body: new URLSearchParams({keyword, pageNo: '1', pageSize: String(pageSize)}),
    credentials: 'include',
  });
  const data = await res.json();
  // 返回结构可能随妙手版本变化：找出第一个「元素带 picturePath 的数组」
  const find = o => Array.isArray(o) ? (o.some(x => x && x.picturePath) ? o : null)
    : (o && typeof o === 'object' ? Object.values(o).map(find).find(Boolean) : null);
  return (find(data) || []).map(p => ({title: p.title, width: p.width, height: p.height, url: p.picturePath}));
}
