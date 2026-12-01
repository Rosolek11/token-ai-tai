const form = document.getElementById('analysis-form');
const addressInput = document.getElementById('address');
const submitButton = document.getElementById('analysis-submit');
const message = document.getElementById('analysis-message');

function showMessage(text, state) {
  message.textContent = text;
  message.dataset.state = state;
}
function resetSubmit() {
  submitButton.disabled = false;
  submitButton.querySelector('span').textContent = isWalletMode() ? 'Analyze wallet' : 'Analyze address';
}
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (submitButton.disabled) return;
  const address = addressInput.value.trim();
  if (!TokenAI.isSolanaAddress(address)) {
    addressInput.setAttribute('aria-invalid', 'true');
    showMessage(address ? 'Enter a valid Solana address: 32–44 Base58 characters that decode to 32 bytes.' : 'Enter a Solana address to continue.', 'error');
    addressInput.focus();
    return;
  }
  addressInput.removeAttribute('aria-invalid');
  submitButton.disabled = true;
  const subjectType = isWalletMode() ? 'wallet' : 'token';
  submitButton.querySelector('span').textContent = 'Opening report…';
  window.location.assign(`/${subjectType}/${encodeURIComponent(address)}`);
});
addressInput.addEventListener('input', () => {
  addressInput.removeAttribute('aria-invalid');
  showMessage('', '');
});
document.getElementById('use-example').addEventListener('click', () => {
  addressInput.value = isWalletMode() ? examples.wallet : examples.token;
  addressInput.removeAttribute('aria-invalid');
  showMessage('', '');
  addressInput.focus();
});
// A form restored from the back/forward cache must be usable again.
window.addEventListener('pageshow', resetSubmit);

const examples = {
  token: 'So11111111111111111111111111111111111111112',
  wallet: '7xKXtg2CW87d8V6zXKBq7cM8Y2FPHwzaAkxqEqD7x4rH',
};
function isWalletMode() {
  return form.elements['subject-type'].value === 'wallet';
}
function updateMode() {
  const wallet = isWalletMode();
  document.getElementById('analysis-scope').textContent = wallet
    ? 'Inspect recent public transactions and their status. The report covers a recent sample.'
    : 'Review market conditions, liquidity and token risk.';
  document.getElementById('example-label').textContent = wallet ? 'Solana example ↗' : 'Wrapped SOL ↗';
  addressInput.placeholder = wallet ? 'Paste a public wallet address' : 'Paste a token or wallet address';
  addressInput.removeAttribute('aria-invalid');
  showMessage('', '');
  resetSubmit();
}
form.addEventListener('change', event => {
  if (event.target.name === 'subject-type') updateMode();
});
if (new URLSearchParams(window.location.search).get('type') === 'wallet') {
  form.elements['subject-type'].value = 'wallet';
}
updateMode();
