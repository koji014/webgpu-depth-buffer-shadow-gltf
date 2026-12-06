const MESSAGES = {
  unsupported: 'お使いの環境は WebGPU に対応していないため、表示できません。',
  lost: 'GPU との接続が切れました。ページを再読み込みしてください。',
} as const;

export type FallbackReason = keyof typeof MESSAGES;

export const showFallback = (reason: FallbackReason) => {
  const element = document.createElement('p');
  element.className = 'fallback';
  element.textContent = MESSAGES[reason];
  document.body.append(element);
};
