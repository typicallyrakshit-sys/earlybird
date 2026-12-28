/**
 * NYDC 2.0 Social Media Content Calendar — Interactive UI Controller
 * Accepts an injected adapter ({ auth, store, resolveAccess }) for clean browser & Vitest execution.
 */
import {
  DEF_DATES,
  KEY_DATE_LABELS,
  WEEKDAYS,
  HOLIDAYS,
  dayNumber,
  isoFromDay,
  weekdayIndex,
  areDatesInOrder,
  getCountdownText,
  formatMonthLabel,
  mergeItems,
  getKnownAssignees,
  canEditItemStatus,
  isAssignedToUser,
  normalizeEmailList,
  normalizeTeamConfig,
  itemsToCsv
} from './social-calendar-data.js';
function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function openDialog(dlg) {
  if (!dlg) return;
  dlg.returnValue = '';
  if (typeof dlg.showModal === 'function') {
    if (!dlg.open) dlg.showModal();
  } else {
    dlg.setAttribute('open', '');
  }
}
function closeDialog(dlg) {
  if (!dlg) return;
  if (typeof dlg.close === 'function') {
    if (dlg.open) dlg.close();
  } else {
    dlg.removeAttribute('open');
  }
}
export function initSocialMediaApp(adapter) {
