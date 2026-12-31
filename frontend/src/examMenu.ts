/** Exam practice only matters to people preparing for one, so it stays out of the menu until switched on in Settings. */
const KEY = 'keyrush-exam-menu';

export const examInMenu = () => localStorage.getItem(KEY) === 'on';
export const setExamInMenu = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off');
