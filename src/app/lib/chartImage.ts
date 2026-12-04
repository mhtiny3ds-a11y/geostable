import type { EChartsOption } from 'echarts';
import { echarts } from '@/app/lib/echarts';

/** Vẽ biểu đồ ngoài màn hình và trả về ảnh PNG (dùng cho báo cáo) */
export function renderChartPng(option: EChartsOption, width = 1000, height = 420): { dataUrl: string; bytes: Uint8Array } {
  const div = document.createElement('div');
  const c = echarts.init(div, undefined, { renderer: 'canvas', width, height, devicePixelRatio: 2 });
  c.setOption({ ...option, animation: false, backgroundColor: '#ffffff' });
  const dataUrl = c.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
  c.dispose();
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { dataUrl, bytes };
}
