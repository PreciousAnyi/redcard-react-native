import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { examOf, SIGNERS, userOf } from '@shared/rules';
import type { Card, Data } from '@shared/types';
import { longDate, when } from './format';
import { toast } from './toast';

const safe = (text: string): string => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const JOBS = { invigilator: 'Invigilator', chief: 'Chief invigilator', officer: 'Exam officer' };

export function reportHtml(data: Data, card: Card): string {
  const exam = examOf(data, card.examId);
  const student = userOf(data, card.studentId);
  const rows: [string, string][] = [
    ['Student', `${student?.name ?? ''}${student?.no ? ` (${student.no})` : ''}`], ['Exam', exam ? `${exam.code}, ${exam.title}` : ''], ['Hall', exam?.hall ?? ''],
    ['Issued', `${longDate(card.issuedAt)}, ${when(card.issuedAt).split(', ')[1]}`], ['Issued by', userOf(data, card.issuedBy)?.name ?? ''], ['Note', card.note || 'None'],
    ['Status', card.status === 'active' ? 'Active' : card.status === 'revoked' ? `Revoked: ${card.revoked?.reason ?? ''}` : 'Settled at a hearing'],
    ...(card.appeal ? ([['Appeal', `${card.appeal.reason} (${card.appeal.state})${card.appeal.note ? ` Decision: ${card.appeal.note}` : ''}`]] as [string, string][]) : []),
  ];
  const signed = SIGNERS.map((as) => { const item = card.signatures.find((one) => one.as === as); return `<div class="sign">${item?.path ? `<svg viewBox="0 0 300 130"><path d="${safe(item.path)}" stroke="#26090C" stroke-width="3" fill="none" stroke-linecap="round"/></svg>` : '<p class="done">Signed</p>'}<b>${safe(userOf(data, item?.userId ?? '')?.name ?? '')}</b><span>${JOBS[as]}</span></div>`; }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${card.ref}</title><style>@page{margin:18mm}body{font-family:Helvetica,Arial,sans-serif;color:#26090C;font-size:14px}header{display:flex;align-items:center;gap:18px;border-bottom:3px solid #BE0F17;padding-bottom:16px}.card{width:54px;height:74px;border-radius:9px;background:#BE0F17;color:#fff;font:700 28px Helvetica;display:flex;align-items:center;justify-content:center;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{font-size:24px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:22px 0}td{padding:10px 0;border-bottom:1px solid #ECDCDD;vertical-align:top}td:first-child{width:120px;color:#6F5356}.signs{display:flex;gap:16px}.sign{flex:1;display:flex;flex-direction:column;gap:3px}.sign svg,.done{height:62px;border-bottom:1px solid #26090C;margin:0 0 6px}.sign span{color:#6F5356}</style></head><body><header><div class="card">${card.points}</div><div><h1>${safe(card.offence)}</h1>RedCard report ${card.ref}</div></header><table>${rows.map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('')}</table><div class="signs">${signed}</div></body></html>`;
}

export async function shareReport(data: Data, card: Card): Promise<void> {
  const html = reportHtml(data, card);
  try {
    if (Platform.OS === 'web') {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
      frame.srcdoc = html;
      frame.onload = () => { frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000); };
      document.body.append(frame);
      return;
    }
    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `${card.ref} report` });
  } catch {
    toast('The report could not be made.', 'error');
  }
}
