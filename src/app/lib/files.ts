export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const buf = r.result as ArrayBuffer;
      // Thử UTF-8, nếu lỗi ký tự thì dùng windows-1258 (Excel tiếng Việt cũ)
      let text = new TextDecoder('utf-8').decode(buf);
      if (text.includes('�')) {
        try {
          text = new TextDecoder('windows-1258').decode(buf);
        } catch {
          /* giữ UTF-8 */
        }
      }
      resolve(text);
    };
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 4000);
}
