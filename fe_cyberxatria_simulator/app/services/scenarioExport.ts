export function downloadJson(data: unknown, fileName: string) {
  const file = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.replace(/[^a-z\d._-]/gi, '-');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
