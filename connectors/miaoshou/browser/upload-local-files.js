// 在妙手「图片管理」页面运行：把页面里生成的图片（File 对象）直接交给「本地上传」，不弹系统选择文件框。
// 用法：
//   1. 先把要传的图准备成 File（例如在页面 canvas 里画好后 canvas.toBlob → new File([blob], '文件名.jpg')）
//   2. msArmLocalUpload(files)
//   3. 点「上传图片」→「本地上传」：文件框被点开时，脚本会把 files 塞进去并触发 change
//   4. 传完用 search-pictures.js 按文件名查地址，核对张数和宽高
function msArmLocalUpload(files) {
  const orig = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file') {
      const dt = new DataTransfer();
      files.forEach(f => dt.items.add(f));
      this.files = dt.files;
      this.dispatchEvent(new Event('change', {bubbles: true}));
      HTMLInputElement.prototype.click = orig; // 只拦截一次
      return;
    }
    return orig.apply(this, arguments);
  };
  return `已准备 ${files.length} 个文件，现在点「上传图片 → 本地上传」`;
}

// 小工具：data URL → File
function msDataUrlToFile(dataUrl, name) {
  const [head, b64] = dataUrl.split(',');
  const mime = head.match(/data:(.*?);/)[1];
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, {type: mime});
}
