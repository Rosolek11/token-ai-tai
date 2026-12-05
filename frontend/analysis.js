const form = document.getElementById('analysis-form');
const addressInput = document.getElementById('address');
const submitButton = document.getElementById('analysis-submit');
const message = document.getElementById('analysis-message');
const pasteButton = document.getElementById('paste-address');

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
pasteButton.addEventListener('click', async () => {
  const previous = addressInput.value;
  pasteButton.disabled = true;
  try {
    const clipboard = await navigator.clipboard.readText();
    if (addressInput.value !== previous || submitButton.disabled) return;
    const address = clipboard.trim();
    if (TokenAI.isSolanaAddress(address)) {
      addressInput.value = address;
      addressInput.removeAttribute('aria-invalid');
      showMessage('Address pasted.', 'success');
    } else {
      showMessage(address ? 'The clipboard does not contain a valid Solana address.' : 'The clipboard is empty.', 'error');
    }
    addressInput.focus();
  } catch {
    if (addressInput.value === previous && !submitButton.disabled) {
      showMessage('Could not read the clipboard. Paste directly into the address field.', 'error');
      addressInput.focus();
    }
  } finally { pasteButton.disabled = false; }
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
    ? 'Use a public wallet address to see a recent sample of its transactions.'
    : 'Use a token contract address to check its market activity and risk.';
  document.getElementById('example-label').textContent = wallet ? 'Solana example ↗' : 'Wrapped SOL ↗';
  addressInput.placeholder = wallet ? 'Paste a public wallet address' : 'Paste a Solana token address';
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
