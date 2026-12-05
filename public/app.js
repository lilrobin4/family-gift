import { currencies, isCryptoCurrency } from './currencies.js';
import { currentLanguage, errorMessage, languages, locale, setLanguage, t } from './i18n.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={gift:'<rect x="4" y="10" width="16" height="11" rx="1"/><path d="M3 7h18v4H3zM12 7v14M12 7C3 7 5 0 9 3l3 4c9 0 7-7 3-4z"/>',heart:'<path d="M20 5c-3-3-7-1-8 2-1-3-5-5-8-2-4 4 0 9 8 15 8-6 12-11 8-15z"/>',plus:'<path d="M12 5v14M5 12h14"/>',check:'<path d="m5 12 4 4L19 6"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-4c0-6 12-6 12 0v4M16 5c5 0 5 6 0 6M18 14c4 0 4 4 4 7"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>'};
const icon=(n)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[n]||icons.gift}</svg>`;
function art(type='gift') {
 const start='<svg viewBox="0 0 300 200" aria-hidden="true" class="art"><g stroke="#2d304b" stroke-width="3" stroke-linejoin="round">';
 if(type==='Experience') return start+'<ellipse cx="150" cy="166" rx="76" ry="10" fill="#d3b8ea" stroke="none"/><path d="M104 72h92l-10 71q-36 25-72 0z" fill="#f28c73"/><ellipse cx="150" cy="73" rx="47" ry="13" fill="#eeb89c"/><path d="M196 87c43-8 42 52-7 44" fill="none"/><path d="M129 47q-14-15 0-30M153 47q-14-15 0-30" fill="none"/><path d="m76 92 4-12 4 12 12 4-12 4-4 12-4-12-12-4z" fill="#ffe393"/></g></svg>';
 if(type==='Made with love') return start+'<path d="m83 45 117-12 17 127-116 14q-17 0-19-16z" fill="#71bfa7"/><path d="m101 48 105-10 15 121-107 11z" fill="#fff8df"/><path d="m107 51 96-9 12 108-96 10z" fill="#f6d969"/><path d="m142 94 10 9 18-24M140 121l45-5M132 63l2 15" fill="none"/><path d="m89 52 13 106" fill="none"/></g></svg>';
 if(type==='Something lovely') return start+'<ellipse cx="150" cy="169" rx="70" ry="9" fill="#adc8d2" stroke="none"/><path d="m130 80-18 65q35 29 70 0l-18-65" fill="#f8fcff"/><path d="m118 126 58 0 6 19q-35 29-70 0z" fill="#af7b55"/><path d="m112 48 74 0-23 44h-29z" fill="#e39572"/><path d="m122 48 16 32m32-32-13 32M117 104h62" fill="none"/><path d="m191 112 29-7 8 27-29 8z" fill="#ffe393"/></g></svg>';
 return start+'<path d="M68 88h164v96H68z" fill="#ff8f77"/><path d="M58 70h184v30H58z" fill="#ffad96"/><path d="M137 70h27v114h-27z" fill="#ffe693"/><path d="M150 70c-82-4-52-70-20-35l20 35c82-4 52-70 20-35z" fill="#ffe693"/><path d="M96 120h22m69 29h22" stroke="#d75c54"/></g></svg>';
}
let room=null,tab='ideas',busy=false,poll=null;
let organizerAccount = null;
let accountIntent = null;
const roomTabs = ['ideas', 'payments', 'card', 'reveal'];
const session=id=>localStorage.getItem('fg:'+id);
function money(value, code = room?.currency || 'USD') {
  const precision = { minimumFractionDigits: 0, maximumFractionDigits: currencies[code].decimals };
  if (isCryptoCurrency(code)) return `${new Intl.NumberFormat(locale(), precision).format(value)} USDT`;
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: code, ...precision }).format(value);
}

function currencyStep(code) {
  const { decimals } = currencies[code];
  return decimals === 0 ? '1' : '0.' + '0'.repeat(decimals - 1) + '1';
}

function currencyOptions() {
  return Object.entries(currencies).map(([code, { name }]) => `<option value="${code}">${code} · ${t(name)}</option>`).join('');
}

const occasions = ['Christmas surprise', 'Holiday surprise', 'Birthday', 'A little thank-you', 'Just because'];
const giftCategories = ['Something lovely', 'Experience', 'Made with love'];
const proofLabels = {
  sourceBank: 'source bank',
  senderName: 'sender name',
  reference: 'reference',
  transactionId: 'transaction ID',
  transactionHash: 'transaction hash',
  transactionUrl: 'transaction link',
};
const methodHeadings = {
  bank: 'Add bank transfer details',
  paypal: 'Add PayPal.Me details',
  crypto: 'Add crypto wallet details',
};
const demoText = (value, demo = room?.demo) => demo ? t(value) : value;
const translatedOptions = (values, selected) => values.map(value =>
  `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(t(value))}</option>`
).join('');
const date=s=>new Intl.DateTimeFormat(locale(),{month:'short',day:'numeric',year:'numeric'}).format(new Date(s));
const brand = (small = false) => `<a class="brand${small ? ' mini' : ''}" href="#" aria-label="${t('Family Gift home')}">
  <img class="brand-mark" src="/family-gift-logo.png?v=3" alt="" width="878" height="195">
</a>`;
function languageSelect() {
  const options = Object.entries(languages).map(([code, label]) =>
    `<option value="${code}" lang="${code}"${code === currentLanguage() ? ' selected' : ''}>${label}</option>`
  );
  return `<select class="language-select" data-language aria-label="${t('Language')}">${options.join('')}</select>`;
}

const header = () => `<header class="site-header">${brand()}
  <nav><a class="nav-tile nav-home" href="#"${!location.hash ? ' aria-current="page"' : ''}>${t('Home')}</a>
    <button class="nav-tile nav-how" data-action="how">${t('How it works')}</button>
    <button class="nav-tile nav-join" data-action="join">${t('Join a room')}</button>
    ${organizerAccount
      ? `<a class="nav-tile nav-join" href="#my-rooms"${location.hash === '#my-rooms' ? ' aria-current="page"' : ''}>${t('My rooms')}</a>`
      : `<button class="nav-tile nav-join" data-action="account">${t('Organizer sign in')}</button>`}
    <button class="nav-tile nav-create" data-action="create">${t('Create a room')}</button></nav>
  ${languageSelect()}</header>`;
const footer=()=>`<footer>${brand(true)}<button class="text-btn" data-action="privacy">${t("Privacy & care")}</button></footer>`;
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),4000);}
async function api(path, data, auth) { const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:data?JSON.stringify(data):undefined});const b=await r.json();if(!r.ok) throw Object.assign(new Error(b.error),{status:r.status});return b; }
function modal(html){const m=$('#modal');m.innerHTML=`<button class="close" aria-label="${t("Close dialog")}" data-action="close">×</button>${html}`;if(!m.open)m.showModal();m.querySelector('input:not([type="hidden"]),textarea,button:not(.close)')?.focus();}
const christmasBell = (className = '') => `<img class="christmas-bell ${className}" src="/christmas-bell.png" alt="" width="240" height="286">`;

function accountForm(mode = 'login') {
  const signup = mode === 'register';
  const title = t(signup ? 'Create organizer account' : 'Organizer sign in');
  modal(`<h2>${title}</h2><p>${t('Members can still join with an invitation and enter their name.')}</p>
    <form id="account-form" data-mode="${mode}">
      <label>${t('Username')}<input name="username" autocomplete="username" autocapitalize="none" maxlength="32" required></label>
      <label>${t('Password')}<input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" ${signup ? 'minlength="12"' : ''} maxlength="128" required></label>
      ${signup ? `<p class="fine">${t('Use at least 12 characters. Keep your password somewhere safe so you can access your rooms again.')}</p>
        <p class="fine">${t('We use your username to manage your rooms. We store a password hash and use a session cookie to keep you signed in.')}</p>` : ''}
      <button class="btn coral wide" type="submit">${title}</button>
    </form>
    <button class="text-btn" data-account-mode="${signup ? 'login' : 'register'}">${t(signup ? 'Already have an account? Sign in' : 'New organizer? Create an account')}</button>`);
}

async function showMyRooms() {
  room = null;
  $('#app').innerHTML = header() + `<main id="main" class="organizer-page" tabindex="-1">
    <section class="organizer-profile" aria-labelledby="organizer-heading">
      <div>
        <h1 id="organizer-heading">${t('Organizer profile')}</h1>
        <p>${organizerAccount
          ? t('Signed in as {username}.', { username: `<strong>${esc(organizerAccount.username)}</strong>` })
          : t('Sign in to manage the gift rooms you organize.')}</p>
      </div>
      ${organizerAccount
        ? `<button class="text-btn" data-action="sign-out">${t('Sign out')}</button>`
        : `<button class="btn coral" data-action="account">${t('Organizer sign in')}</button>`}
    </section>
    ${organizerAccount ? `<section aria-labelledby="owned-rooms-heading">
      <div class="owned-rooms-heading">
        <h2 id="owned-rooms-heading">${t('My rooms')}</h2>
        <button class="btn coral small" data-action="create">${icon('plus')} ${t('Create a room')}</button>
      </div>
      <div id="owned-rooms" aria-live="polite" aria-busy="true"><p>${t('Loading your rooms…')}</p></div>
    </section>` : ''}
  </main>` + footer();
  $('#main').focus({ preventScroll:true });
  if (!organizerAccount) return;

  const list = $('#owned-rooms');
  try {
    const { rooms } = await api('account/rooms');
    if (!list.isConnected || location.hash !== '#my-rooms') return;
    list.innerHTML = rooms.length ? `<ul class="owned-rooms">${rooms.map(item => `
      <li><a href="#room/${esc(item.id)}">
        <span class="owned-room-occasion">${esc(t(item.occasion))}</span>
        <strong>${esc(item.recipient)}</strong>
        <span class="owned-room-action">${t('Open gift room')} <span aria-hidden="true">→</span></span>
      </a></li>`).join('')}</ul>` : `<p class="owned-rooms-message">${t('You have not created a gift room yet.')}</p>`;
  } catch (error) {
    if (!list.isConnected || location.hash !== '#my-rooms') return;
    if (error.status === 401) {
      organizerAccount = null;
      await showMyRooms();
    } else {
      list.textContent = errorMessage(error.message);
    }
  } finally {
    list.removeAttribute('aria-busy');
  }
}

async function claimCurrentRoom() {
  const id = room.id;
  await mutate('claim');
  localStorage.removeItem('fg:' + id);
  $('#modal').close();
  toast(t('This room is now linked to your organizer account.'));
}

function home() {
  room = null;
  $('#app').innerHTML = header() + `
    <main tabindex="-1" id="main" class="christmas-home">
      <section class="christmas-hero" aria-labelledby="home-heading">
        <div class="hero-copy">
          <div class="eyebrow christmas-eyebrow">${christmasBell('hero-bell')} ${t("CHRISTMAS GIFT PLANNING")}</div>
          <h1 id="home-heading"><span>${t('One gift,')}</span> <em>${t('from all of us.')}</em></h1>
          <p>${t("Bring everyone together to pick a Christmas gift, chip in, and write one card they’ll want to keep.")}</p>
          <div class="hero-actions">
            <button class="btn coral" data-action="create">${t("Start a gift room")} ${icon('plus')}</button>
            <button class="btn secondary" data-action="demo">${t("Explore a demo room")} <span aria-hidden="true">→</span></button>
          </div>
        </div>
        <div class="hero-photo"><img src="/christmas-gift-wrapping-v2.webp" alt="" width="1080" height="1350" fetchpriority="high" decoding="async"></div>
      </section>
      <section class="christmas-how" id="how" aria-labelledby="how-heading">
        <h2 id="how-heading">${t("How Family Gift works")}</h2>
        <div class="how-content">
          <div class="steps">
            <article><span class="step-icon">${icon('people')}</span><h3>${t("Invite your people")}</h3><p>${t("Make a room for someone special and share the invitation with your group.")}</p></article>
            <article><span class="step-icon">${icon('gift')}</span><h3>${t("Pick a gift together")}</h3><p>${t("Set a budget, suggest ideas, and vote. Track what everyone plans to contribute.")}</p></article>
            <article><span class="step-icon">${icon('mail')}</span><h3>${t("Open the surprise")}</h3><p>${t("Write a shared card and give the recipient their own link to open on the day.")}</p></article>
          </div>
          <div class="how-photo"><img src="/christmas-evergreen.jpg" alt="" width="1774" height="887" loading="lazy" decoding="async"></div>
        </div>
      </section>
    </main>` + footer();
}
function roomDetailsFields(occasion = occasions[0], description = '') {
  const options = occasions.includes(occasion) ? occasions : [...occasions, occasion];
  return `<label>${t('What’s the occasion?')}
      <select name="occasion">${translatedOptions(options, occasion)}</select>
    </label>
    <label>${t('Gift description')} <span class="muted">${t('(optional)')}</span>
      <textarea name="description" maxlength="500" rows="3" aria-describedby="description-hint" placeholder="${t('e.g. A Christmas gift from the grandchildren to thank Grandma for bringing us together.')}">${esc(description)}</textarea>
    </label>
    <p class="fine" id="description-hint">${t('Room members can read this description.')}</p>`;
}

function createForm() {
  const date = new Date(Date.now() + 7 * 86400000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  modal(`<div class="eyebrow">${t('SOMETHING GOOD STARTS HERE')}</div>
    <h2>${t('Who are we celebrating?')}</h2><p>${t('Give your surprise a little home.')}</p>
    <form id="create-form">
      <label>${t('Your name')}<input name="name" placeholder="${t('e.g. Alex')}" maxlength="40" required></label>
      <label>${t('The lucky person')}<input name="recipient" placeholder="${t('e.g. Mom')}" maxlength="50" required></label>
      ${roomDetailsFields()}
      <div class="form-row">
        <label>${t('Gift budget')}<input name="budget" type="number" min="${currencyStep('USD')}" step="${currencyStep('USD')}" max="1000000000" value="150" required></label>
        <label>${t('Currency')}<select name="currency">${currencyOptions()}</select></label>
      </div>
      <label>${t('When should the surprise open?')}<input name="revealAt" type="datetime-local" value="${date.toISOString().slice(0,16)}" required></label>
      <p class="fine">${t('This is a planning space. Access your room again from My rooms.')}</p>
      <button class="btn coral wide" type="submit">${t('Create our gift room')} ${icon('gift')}</button>
    </form>`);
}

function roomDetailsForm() {
  modal(`<h2>${t('Edit room details')}</h2><form id="details-form">
    ${roomDetailsFields(room.occasion, room.description)}
    <button class="btn coral wide" type="submit">${t('Save room details')}</button>
  </form>`);
}

function roomDetailsPanel({ description, me }) {
  if (!description && !me.host) return '';
  return `<section class="room-details" aria-labelledby="gift-description-heading">
    <div>
      <h2 id="gift-description-heading">${t('Gift description')}</h2>
      <p>${description ? esc(description) : t('Add a short description to tell members what you’re planning.')}</p>
    </div>
    ${me.host ? `<button class="text-btn" data-action="edit-details">${t('Edit room details')}</button>` : ''}
  </section>`;
}
function ideaForm(){modal(`<div class="eyebrow">${t("A LITTLE INSPIRATION")}</div><h2>${t("What would {name} love?", { name: esc(demoText(room.recipient)) })}</h2><form id="idea-form"><label>${t("Your gift idea")}<input name="title" maxlength="80" required placeholder="${t("A pottery afternoon, maybe?")}"></label><label>${t("Why it’s just right")}<textarea name="note" maxlength="500" required placeholder="${t("Tell everyone what makes it special…")}"></textarea></label><div class="form-row"><label>${t("Estimated price")}<input name="price" type="number" min="0" step="${currencyStep(room.currency)}" max="1000000000" required></label><label>${t("Kind of gift")}<select name="category">${translatedOptions(giftCategories)}</select></label></div><label>${t("Product or experience link")} <span class="muted">${t("(optional)")}</span><input name="url" type="url" placeholder="https://"></label><button class="btn coral wide">${t("Add to our ideas")} ${icon('plus')}</button></form>`);}

const paymentStatuses = { confirmed: 'Paid', pending: 'Awaiting confirmation', rejected: 'Needs review' };
const paymentPrivacyNotice = () => `<p class="fine">${t('Do not enter card numbers, CVV, PINs, one-time codes, or wallet recovery phrases.')}</p>`;

function paymentMethodCard(method, room) {
  const title = esc(demoText(method.label));
  const details = {
    bank: () => `${esc(demoText(method.bank))} · ${esc(demoText(method.holder))}<br><strong>${esc(method.account)}</strong>`,
    paypal: () => `<a href="${esc(method.link)}" target="_blank" rel="noopener noreferrer">${esc(method.link)}</a>`,
    crypto: () => `${t('On {network} ({asset})', { network: esc(method.network), asset: esc(method.asset) })}<br><code>${esc(method.address)}</code>`,
  };
  return `<article class="payment-method">
    <div class="method-title"><span>${icon('gift')} ${title}</span><b>${t(method.disabled ? 'Inactive' : method.type.toUpperCase())}</b></div>
    ${method.disabled ? '' : `<p>${details[method.type]()}</p>`}
    <div class="payment-actions">
      ${!method.disabled && !room.fundingClosed && room.myPayment?.status !== 'confirmed'
        ? `<button class="btn small" data-paymethod="${method.id}">${t("I've sent money here")}</button>` : ''}
      ${room.me.host && !method.disabled ? `<button class="text-btn" data-disable-method="${method.id}">${t('Disable method')}</button>` : ''}
    </div>
  </article>`;
}

function paymentPersonCard(person, room) {
  const payment = person.payment;
  const name = esc(demoText(person.name));
  const method = room.methods.find(item => item.id === payment?.methodId);
  const canReview = room.me.host && payment?.status === 'pending';
  return `<article class="payment-person">
    <div class="person-top"><strong>${name}${person.id === room.me.id ? ` ${t('(you)')}` : ''}</strong>
    <span class="payment-status status-${payment?.status || 'none'}">${t(paymentStatuses[payment?.status] || 'Not sent')}</span></div>
    <p>${person.pledge ? t('{amount} planned', { amount: money(person.pledge) }) : t('No amount yet')}
      ${payment ? ` · ${t('{amount} submitted', { amount: money(payment.amount) })}` : ''}</p>
    ${canReview ? `<div class="proof">
      <small>${t('PAYMENT DETAILS')} · ${esc(demoText(method?.label || t('Method')))}</small>
      ${Object.entries(room.paymentProofs?.[person.id] || {}).map(([key,value]) =>
        `<div>${t(proofLabels[key] || key)}: <strong>${esc(demoText(value))}</strong></div>`).join('')}
      </div><div class="review-actions">
      <button data-review="confirmed" data-member="${person.id}">${t('Confirm received')}</button>
      <button data-review="rejected" data-member="${person.id}">${t('Mark unresolved')}</button>
      </div>` : ''}
  </article>`;
}

function paymentPanel(r) {
  const methods = r.methods.filter(method => !method.disabled || r.me.host);
  return `<div class="section-heading">
    <div><h2>${t("Everyone's in the loop.")}</h2>
    <p>${t("See who's joined, what they plan to give, and which transfers the organizer has confirmed.")}</p></div>
    ${r.me.host ? `<div class="payment-actions">
      <button class="btn coral" data-action="add-method">${icon('plus')} ${t('Add payment method')}</button>
      <button class="text-btn" data-action="toggle-funding">${t(r.fundingClosed ? 'Reopen contributions' : 'Close contributions')}</button>
    </div>` : ''}
  </div>
  ${r.demo ? `<p class="funding-notice">${t('Demo payments are fictional. Do not send money to the example account.')}</p>` : ''}
  ${r.fundingClosed ? `<p class="funding-notice">${t('Contributions are closed. The organizer can still review previous reports.')}</p>` : ''}
  <div class="funding-summary">
    <div><span>${t('PLANNED')}</span><strong>${money(r.pledged)}</strong></div>
    <div><span>${t('CONFIRMED RECEIVED')}</span><strong>${money(r.paid)}</strong></div>
    <div><span>${t('GIFT BUDGET')}</span><strong>${money(r.budget)}</strong></div>
  </div>
  <p class="payment-caption">${t('Members send money directly to the organizer. Only the organizer confirms a transfer after checking the destination account.')}</p>
  <div class="payment-layout">
    <div><h3>${t('Ways to send')}</h3><div class="payment-methods">
      ${methods.length ? methods.map(method => paymentMethodCard(method,r)).join('') :
        `<div class="empty"><h3>${t('Payment details are coming.')}</h3><p>${t('The organizer will add the payment destination.')}</p></div>`}
    </div></div>
    <div><h3>${t('People in this room')}</h3><div class="payment-members">
      ${r.members.map(person => paymentPersonCard(person,r)).join('')}
    </div></div>
  </div>`;
}
function methodForm(type){
 const walletAsset = isCryptoCurrency(room.currency) ? '<input name="asset" value="USDT" readonly>' : '<input name="asset" required maxlength="20" placeholder="USDT">';
 modal(`<div class="eyebrow">${t("DIRECT TO THE ORGANIZER")}</div><h2>${t(methodHeadings[type])}</h2><p>${t("These instructions appear only to members who joined this room. Existing instructions remain visible after a transfer is submitted.")}</p><form id="method-form"><input type="hidden" name="type" value="${type}"><label>${t("Display label")}<input name="label" required maxlength="50" placeholder="${t("e.g. Alex’s payment method")}"></label>${type==='bank'?`<label>${t("Bank name")}<input name="bank" required maxlength="60"></label><label>${t("Account holder")}<input name="holder" required maxlength="80"></label><label>${t("Bank account number")}<input name="account" required maxlength="60"></label>`:type==='paypal'?`<label>${t("PayPal.Me link")}<input name="link" type="url" required placeholder="https://paypal.me/yourname"></label>`:`<div class="form-row"><label>${t("Asset")}${walletAsset}</label><label>${t("Network")}<input name="network" required maxlength="40" placeholder="${t("e.g. Tron or Ethereum")}"></label></div><label>${t("Wallet address")}<input name="address" required maxlength="150"></label>`}${paymentPrivacyNotice()}<button class="btn coral wide">${t("Save payment method")}</button></form>`);}
function paymentForm(id){const m=room.methods.find(x=>x.id===id);if(!m)return;modal(`<div class="eyebrow">${t("PAYMENT REPORT")}</div><h2>${t("Sent money to {method}?", { method: esc(demoText(m.label)) })}</h2><p>${t("Submit the transfer details so the organizer can check and confirm your payment.")}</p><form id="payment-form"><input type="hidden" name="methodId" value="${m.id}"><label>${t("Amount in {currency}", { currency: room.currency })}<input name="amount" type="number" min="${currencyStep(room.currency)}" max="1000000000" step="${currencyStep(room.currency)}" value="${room.myPledge||''}" required></label>${m.type==='bank'?`<label>${t("Sending bank")}<input name="sourceBank" required maxlength="60" placeholder="${t("Bank you transferred from")}"></label><label>${t("Sender account name")}<input name="senderName" required maxlength="80"></label><label>${t("Transfer reference / receipt number")}<input name="reference" required maxlength="100"></label>`:m.type==='paypal'?`<label>${t("Sender name")}<input name="senderName" required maxlength="80"></label><label>${t("PayPal transaction ID")}<input name="transactionId" required maxlength="120"></label>`:`<label>${t("Transaction hash or explorer link")}<input name="transactionHash" required maxlength="1024" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="transaction-proof-hint"></label><p class="fine" id="transaction-proof-hint">${t("Copy the hash or transaction link from your wallet.")}</p>`}${m.type==='crypto'?`<p class="fine">${t("Use {asset} on {network}.", { asset: esc(m.asset), network: esc(m.network) })} ${isCryptoCurrency(room.currency)?t("Check the destination address before sending."):t("Enter the amount in the room currency ({currency}).", { currency: room.currency })}</p>`:''}<p class="fine">${t("The organizer reviews your proof. Other members can see the payment amount and status.")}</p>${paymentPrivacyNotice()}<button class="btn coral wide">${t("Send payment details")}</button></form>`);}
function renderRoom(){const r=room;const selected=r.ideas.find(i=>i.id===r.selected);$('#app').innerHTML=header()+`<main tabindex="-1" id="main" class="room-main"><div class="room-breadcrumb"><a href="#">${t("Home")}</a><span>/</span> ${t("Our gift room")} ${r.demo?`<span class="demo-tag">${t("YOUR PRIVATE DEMO")}</span>`:''}</div><section class="room-banner"><div><div class="eyebrow">${esc(t(r.occasion))} · ${r.revealed?t("OPENED WITH LOVE"):t("A SURPRISE IN THE MAKING")}</div><h1>${t("Gift for {name}", { name: esc(demoText(r.recipient)) })}</h1><div class="room-meta"><span>${icon("gift")} ${t("{amount} budget", { amount: money(r.budget) })}</span><span>${icon("mail")} ${t("Opens {date}", { date: date(r.revealAt) })}</span></div></div><div class="room-banner-right"><div class="little-gift" aria-hidden="true">${christmasBell('room-bell')}</div><button class="btn" data-action="invite">${icon('people')} ${t("Invite your people")}</button></div></section>${roomDetailsPanel(r)}<div class="room-bar"><div class="room-tabs" role="tablist" aria-label="${t("Room sections")}">${[['ideas',t("Gift ideas"),'gift'],['payments',t("Payments"),'people'],['card',t("Group card"),'mail'],['reveal',t("The surprise"),'spark']].map(([id,label,ic])=>`<button role="tab" id="room-tab-${id}" aria-selected="${tab===id}" aria-controls="room-panel" tabindex="${tab===id?0:-1}" class="room-tab" data-tab="${id}"><span class="room-tab-icon">${icon(ic)}</span><span>${label}</span></button>`).join('')}</div><div class="members"><div class="avatars">${r.members.slice(0,5).map((m,i)=>`<b title="${esc(demoText(m.name))}" class="av-${i%4}">${esc(demoText(m.name)[0].toUpperCase())}</b>`).join('')}</div><span>${t(r.members.length === 1 ? "{count} person in on it" : "{count} people in on it", { count: r.members.length })}</span></div></div><section id="room-panel" class="room-content" role="tabpanel" aria-labelledby="room-tab-${tab}" tabindex="0" data-section="${tab}">${tab==='ideas'?`<div class="section-heading"><div><h2>${selected?t("The votes are in."):t("Gift ideas")}</h2><p>${selected?t("Your organizer has chosen the gift. Time to make the card special."):t("Bring an idea. Pick your favorite. Keep the surprise.")}</p></div>${!r.votingClosed?'<button class="btn coral" data-action="idea">'+icon('plus')+` ${t("Add a gift idea")}</button>`:''}</div><div class="vote-note">${icon('lock')} ${r.votingClosed?t("Voting is closed. Compare the results below."):t("{votes} of {members} people have voted. Votes stay private until voting closes.", { votes: r.voteCount, members: r.members.length })}</div>${r.me.host&&!r.votingClosed&&r.ideas.length?`<button class="text-btn close-voting" data-action="close-vote">${t("Close voting & see results")}</button>`:''}<div class="idea-grid">${r.ideas.map((i,n)=>`<article class="idea-card ${selected?.id===i.id?'chosen':''}"><div class="idea-art color-${n%3}"><span class="category">${esc(t(i.category))}</span>${art(i.category)}${selected?.id===i.id?'<span class="chosen-badge">'+icon('check')+` ${t("THE ONE!")}</span>`:''}</div><div class="idea-body"><div class="price-row"><span>${t("From {name}", { name: esc(demoText(r.members.find(m => m.id === i.author)?.name || t("THE GROUP"))) })}</span><strong>${money(i.price)}</strong></div><h3>${esc(demoText(i.title))}</h3><p>${esc(demoText(i.note))}</p>${i.price>r.budget?`<small class="budget-note">${t("Above the group budget")}</small>`:''}${i.url?`<a class="product-link" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${t("View gift details")}</a>`:''}<div class="idea-bottom">${r.votingClosed?`<span class="votes">${t(i.votes === 1 ? "{count} vote" : "{count} votes", { count: i.votes })}</span>`:`<button class="vote-btn ${r.myVote===i.id?'voted':''}" data-vote="${i.id}">${icon(r.myVote===i.id?'check':'heart')} ${r.myVote===i.id?t("Your pick"):t("This gets my vote")}</button>`}${r.me.host&&!selected?`<button class="select-btn" data-select="${i.id}">${t("Choose gift")}</button>`:''}</div></div></article>`).join('')}${!r.ideas.length?`<div class="empty"><span>${icon('gift')}</span><h3>${t("The best idea could be yours.")}</h3><p>${t("Add the first gift idea and get everyone thinking.")}</p><button class="btn" data-action="idea">${t("Add an idea")}</button></div>`:''}</div><div class="pledge-strip"><div><span class="eyebrow">${t("A LITTLE FROM EVERYONE")}</span><h3>${money(r.pledged)} <span>${t("of {budget} planned", { budget: money(r.budget) })}</span></h3><p>${t("{amount} each if shared equally. Contributions are promises, not payments.", { amount: money(r.budget / r.members.length) })}</p></div>${!r.fundingClosed&&r.myPayment?.status!=='confirmed'?'<button class="btn" data-action="pledge">'+(r.myPledge?t("Update my contribution"):t("I’ll chip in"))+'</button>':''}</div><div class="room-tip">${icon('heart')} ${t("A shared budget, not a checkout. Arrange purchases and contributions with your group.")}</div>`:tab==='payments'?paymentPanel(r):tab==='card'?`<div class="section-heading"><div><h2>${t("Group card")}</h2><p>${t("Everyone’s words, gathered into one beautiful card.")}</p></div>${!r.revealed?'<button class="btn coral" data-action="message">'+icon('plus')+' '+(r.messages.some(m=>m.author===r.me.id)?t("Edit your note"):t("Write a little note"))+'</button>':''}</div><div class="message-grid">${r.messages.map((m,n)=>`<article class="message-card color-${n%3}"><span class="quote">“</span><p>${esc(demoText(m.text, r.demo))}</p><span class="signature">${t("With love, {name}", { name: esc(demoText(m.name, r.demo)) })}</span>${m.author===r.me.id?`<small>${t("Your note")}</small>`:''}</article>`).join('')||`<div class="empty"><h3>${t("A few words mean a lot.")}</h3><p>${t("Be the first to leave a note.")}</p></div>`}</div>`:`<div class="reveal-panel"><div class="reveal-art">${art()}</div><div><div class="eyebrow">${r.revealed?t("THE SURPRISE IS OPEN"):t("SAVE THE HAPPY TEARS")}</div><h2>${r.revealed?t("A gift, from all of you."):t("One lovely moment, together.")}</h2><p>${selected?t("The gift is chosen: {gift}.", { gift: `<strong>${esc(demoText(selected.title))}</strong>` }):t("Choose the final gift before the surprise can open.")} ${t("{count} notes are tucked inside the card.", { count: r.messages.length })}</p><p>${t("Scheduled for {date} in your timezone.", { date: esc(new Date(r.revealAt).toLocaleString(locale())) })}</p>${r.me.host?`<div class="reveal-actions"><button class="btn" data-action="recipient-link">${icon('copy')} ${t("Recipient link")}</button>${!r.revealed&&selected?`<button class="btn coral" data-action="reveal">${t("Open the surprise now")}</button>`:''}</div><p class="fine">${t("The recipient link hides ideas, votes, and the card until reveal time.")}</p>`:`<p>${t("Your organizer will share the surprise with the lucky person.")}</p>`}</div></div>`}</section><div class="room-foot"><span>${t("You’re here as {name}", { name: `<strong>${esc(demoText(r.me.name))}</strong>` })}${r.me.host ? ` · ${t("Organizer")}` : ""}</span>${!r.me.accountHost?`<button class="text-btn" data-action="member-link">${t("Save my access link")}</button>`:""}${r.me.host&&!r.me.accountHost&&!r.demo?`<button class="text-btn" data-action="claim-room">${t("Link organizer account")}</button>`:""}${r.me.host?`<button class="text-btn danger" data-action="delete">${t("Delete room data")}</button>`:''}</div></main>`+footer();}
function link(kind){return location.origin+location.pathname+'#'+kind+'/'+room.id+'/'+(kind==='join'?room.invite:kind==='gift'?room.recipientToken:session(room.id));}
function linkModal(kind){const title=kind==='join'?t("Good things need good people."):kind==='gift'?t("For the lucky person."):t("Your key to this room.");modal(`<div class="eyebrow">${kind==='gift'?t("RECIPIENT LINK"):kind==='join'?t("MEMBER INVITATION"):t("PRIVATE ACCESS LINK")}</div><h2>${title}</h2><p>${kind==='join'?t("Anyone with this invitation can join the planning. Keep it away from the recipient."):kind==='gift'?t("Share this with the recipient. The surprise stays sealed until it is ready."):t("Keep this link somewhere safe. It restores your identity on another device. Do not share it with others.")}</p><label>${t("Link")}<input id="share-link" readonly value="${esc(link(kind))}"></label><button class="btn coral wide" data-action="copy">${icon('copy')} ${t("Copy link")}</button>`);}
async function demo(){const r=await api('rooms',{name:'You',recipient:'Mom',occasion:'Holiday surprise',budget:150,currency:'USD',revealAt:new Date(Date.now()+7*86400000).toISOString(),demo:true});enter(r);}
function enter(r){if(r.token)localStorage.setItem('fg:'+r.room.id,r.token);room=r.room;tab='ideas';$('#modal').close();location.hash='room/'+room.id;renderRoom();}

async function mutate(action, data = {}) {
  const id = room.id;
  busy = true;
  try {
    const updated = await api(`rooms/${id}/${action}`, data, session(id));
    if (room?.id === id && location.hash === '#room/' + id) {
      room = updated;
      renderRoom();
    }
    return updated;
  } finally { busy = false; }
}

function selectRoomTab(id) {
  if (!roomTabs.includes(id)) return;
  tab = id;
  renderRoom();
  $(`#room-tab-${tab}`)?.focus({ preventScroll:true });
}

document.addEventListener('keydown', event => {
  const button = event.target.closest('.room-tab');
  if (!button) return;
  const index = roomTabs.indexOf(button.dataset.tab);
  const positions = { ArrowRight:(index+1)%roomTabs.length, ArrowLeft:(index+roomTabs.length-1)%roomTabs.length, Home:0, End:roomTabs.length-1 };
  if (!Object.hasOwn(positions,event.key)) return;
  event.preventDefault();
  selectRoomTab(roomTabs[positions[event.key]]);
});
async function route(){clearInterval(poll);const [kind,id,key]=location.hash.slice(1).split('/');if(kind==='main'){document.querySelector('main')?.focus();return;}window.scrollTo(0,0);if(!kind){home();return;}
 try{
  if(location.hash==='#my-rooms'){await showMyRooms();return;}
  if(kind==='access'){
    const existing = await existingRoom(id);
    if (!existing) {
      await api('rooms/'+id,null,key);
      localStorage.setItem('fg:'+id,key);
    }
    location.replace('#room/'+id);return;
  }
  if(kind==='room'){
    const fresh = await api('rooms/'+id,null,session(id));
    if(location.hash !== '#room/'+id) return;
    room=fresh;renderRoom();
    poll=setInterval(async()=>{
      if(document.hidden||$('#modal').open||busy)return;
      const previous = room;
      try {
        const updated=await api('rooms/'+id,null,session(id));
        if(busy||$('#modal').open||room!==previous||location.hash!=='#room/'+id)return;
        if(JSON.stringify(updated)!==JSON.stringify(room)){
          const focus = document.activeElement?.dataset.tab;
          room=updated;
          if(focus) selectRoomTab(tab); else renderRoom();
        }
      } catch {}
    },5000);return;
  }
  if(kind==='join'){
    const r=await api('rooms/'+id+'/join',null,key);
    if(await existingRoom(id)){location.replace('#room/'+id);return;}
    if(location.hash !== '#join/'+id+'/'+key)return;
    home();
    modal(`<div class="invite-language">${languageSelect()}</div><div class="eyebrow">${t("YOU’RE IN ON THE SURPRISE")}</div><h2>${t("A little something for {name}.", { name: esc(demoText(r.recipient, r.demo)) })}</h2><p>${esc(t(r.occasion))}. ${t("Join the people making it happen.")}</p><form id="join-form" data-id="${esc(id)}" data-key="${esc(key)}"><label>${t("Your name")}<input name="name" required maxlength="40" placeholder="${t("What should we call you?")}"></label><p class="fine">${t("Room members can see your name. The recipient can see it when the surprise opens.")}</p><button class="btn coral wide">${t("Join the gift room")}</button></form>`);return;}
  if(kind==='gift'){const r=await api('rooms/'+id+'/recipient',null,key);$('#app').innerHTML=header()+`<main tabindex="-1" id="main" class="recipient-page"><div class="eyebrow">${t("A LITTLE FROM EVERYONE. A LOT OF LOVE.")}</div><h1>${t("For you,")}<br><span>${esc(demoText(r.recipient, r.demo))}.</span></h1><div class="recipient-gift">${art()}</div>${r.ready?`<h2>${esc(demoText(r.gift.title, r.demo))}</h2><p>${esc(demoText(r.gift.note, r.demo))}</p><div class="message-grid">${r.messages.map((m,n)=>`<article class="message-card color-${n%3}"><p>${esc(demoText(m.text, r.demo))}</p><span class="signature">${t("With love, {name}", { name: esc(demoText(m.name, r.demo)) })}</span></article>`).join('')}</div><p class="from-everyone">${t("With love from {names}.", { names: esc(new Intl.ListFormat(locale()).format(r.members.map(name => demoText(name, r.demo)))) })}</p>`:`<h2>${t("Something lovely is on its way.")}</h2><p>${t("Your surprise is tucked away until {date}.", { date: date(r.revealAt) })}<br>${t("Come back then. We promise it’s worth the wait.")}</p><button class="btn" data-action="refresh">${t("Check the surprise")}</button>`}</main>`+footer();return;}
  throw new Error('This link doesn’t look quite right.');
 }catch(e){home();toast(errorMessage(e.message));}}
async function existingRoom(id) {
  const token = session(id);
  if (!token && !organizerAccount) return null;
  try { return await api('rooms/'+id,null,token); } catch { return null; }
}

document.addEventListener('click',async e=>{
 if(e.target.closest('.skip')) {
   e.preventDefault();
   const main = $('#main');
   main?.focus();
   main?.scrollIntoView({block:'start'});
   return;
 }
 const b=e.target.closest('button');if(!b)return;try{
 if(b.dataset.tab){selectRoomTab(b.dataset.tab);return;}
 if(b.dataset.vote){await mutate('vote',{ideaId:b.dataset.vote});toast(t("Your vote is tucked away. You can change it until voting closes."));return;}
 if(b.dataset.paymethod){paymentForm(b.dataset.paymethod);return;}
 if(b.dataset.review){
   const person=room.members.find(x=>x.id===b.dataset.member);
   if(!person?.payment)return;
   const title=t(b.dataset.review==='confirmed'?'Confirm money received?':'Mark payment unresolved?');
   modal(`<h2>${title}</h2>
     <p>${t('Review {amount} from {name}.',{amount:money(person.payment.amount),name:esc(demoText(person.name))})}</p>
     <p>${t("Check your own payment account before updating {name}’s status. Everyone in the room will see the result.",{name:esc(demoText(person.name))})}</p>
     <button class="btn coral wide" data-confirm-review="${b.dataset.review}" data-member="${person.id}" data-payment-version="${person.payment.version}">${t("Update payment status")}</button>`);
   return;
 }
 if(b.dataset.confirmReview){
   b.disabled=true;
   try {
     await mutate('review-payment',{memberId:b.dataset.member,decision:b.dataset.confirmReview,version:b.dataset.paymentVersion});
     $('#modal').close();
     toast(t("Payment status updated."));
   } catch (error) {
     $('#modal').close();
     await route();
     throw error;
   }
   return;
 }
 if(b.dataset.disableMethod){
   const method=room.methods.find(item=>item.id===b.dataset.disableMethod);
   if(!method)return;
   modal(`<h2>${t('Disable this payment method?')}</h2>
     <p>${t('Members will no longer be able to use this destination. Previous reports remain available for review.')}</p>
     <button class="btn coral wide" data-confirm-disable="${method.id}">${t('Disable method')}</button>`);
   return;
 }
 if(b.dataset.confirmDisable){
   await mutate('disable-method',{methodId:b.dataset.confirmDisable});
   $('#modal').close();
   toast(t('Payment method disabled.'));
   return;
 }
 if(b.dataset.select){modal(`<h2>${t("Found the one?")}</h2><p>${t("This closes voting and locks the gift for the group. The surprise will open on its scheduled date.")}</p><button class="btn coral wide" data-confirm-select="${b.dataset.select}">${t("Choose this gift")}</button>`);return;}
 if(b.dataset.confirmSelect){await mutate('select',{ideaId:b.dataset.confirmSelect});$('#modal').close();toast(t("The gift is chosen. Let’s fill the card with love."));return;}
 const a=b.dataset.action;
 if(b.dataset.accountMode){accountForm(b.dataset.accountMode);return;}
 if(a==='account') {
   accountIntent=null;
   accountForm();
   return;
 }
 if(a==='sign-out') {
   await api('account/logout',{});
   organizerAccount=null;
   $('#modal').close();
   if (location.hash==='#my-rooms' || room?.me.accountHost) location.hash='';
   else if (room) renderRoom();
   else await route();
   return;
 }
 if(a==='claim-room') {
   if(organizerAccount) await claimCurrentRoom();
   else { accountIntent='claim'; accountForm(); }
   return;
 }
 if(a==='create') {
   if(organizerAccount) createForm();
   else { accountIntent='create'; accountForm(); }
 }
 if(a==='close')$('#modal').close();if(a==='idea')ideaForm();
 if(a==='edit-details')roomDetailsForm();
 if(a==='demo'){b.disabled=true;await demo();}
 if(a==='how'){if(location.hash){location.hash='';setTimeout(()=>$('#how')?.scrollIntoView({behavior:'smooth'}),50);}else $('#how').scrollIntoView({behavior:'smooth'});}
 if(a==='join')modal(`<h2>${t("Got an invitation?")}</h2><p>${t("Paste the invitation link your organizer shared.")}</p><form id="invite-form"><label>${t("Invitation link")}<input type="url" name="link" required placeholder="http://…/#join/…"></label><button class="btn coral wide">${t("Find my people")}</button></form>`);
 if(a==='invite')linkModal('join');if(a==='recipient-link')linkModal('gift');if(a==='member-link')linkModal('access');
 if(a==='copy'){try{await navigator.clipboard.writeText($('#share-link').value);toast(t("Link copied."));}catch{$('#share-link').select();toast(t("Select and copy the link above."));}}
 if(a==='toggle-funding'){
   const closed=!room.fundingClosed;
   await mutate('funding',{closed});
   toast(t(closed?'Contributions are closed.':'Contributions reopened.'));
   return;
 }
 if(a==='add-method' && isCryptoCurrency(room.currency)){methodForm('crypto');return;}
 if(a==='add-method')modal(`<h2>${t("How can people send you money?")}</h2><p>${t("Choose a method. Members can use whichever one suits them.")}</p><div class="method-choice"><button class="btn" data-method="bank">${t("Bank transfer")}</button><button class="btn" data-method="paypal">PayPal.Me</button><button class="btn" data-method="crypto">${t("Crypto wallet")}</button></div>`);
 if(b.dataset.method)methodForm(b.dataset.method);
 if(a==='pledge')modal(`<div class="eyebrow">${t("ONE THOUGHTFUL GIFT, TOGETHER")}</div><h2>${t("A little goes a long way.")}</h2><p>${t("Let the group know what you plan to contribute. No money is collected here.")}</p><form id="pledge-form"><label>${t("Your planned contribution ({currency})", { currency: room.currency })}<input name="amount" type="number" min="0" max="1000000000" step="${currencyStep(room.currency)}" value="${room.myPledge||''}" required></label><p class="fine">${t("Use 0 to withdraw your promise. Arrange payment directly with your organizer.")}</p><button class="btn coral wide">${t("Save my contribution")}</button></form>`);
 if(a==='message'){const old=room.messages.find(m=>m.author===room.me.id);modal(`<div class="eyebrow">${t("WORDS THEY’LL WANT TO KEEP")}</div><h2>${t("A note for {name}.", { name: esc(demoText(room.recipient)) })}</h2><form id="message-form"><label>${t("Your message")}<textarea name="text" maxlength="600" required placeholder="${t("What would you love to say?")}">${esc(old?.text||'')}</textarea></label><p class="fine">${t("Signed with your name, {name}. You can edit until the card opens.", { name: esc(demoText(room.me.name)) })}</p><button class="btn coral wide">${t("Tuck it into the card")} ${icon('mail')}</button></form>`);}
 if(a==='close-vote')modal(`<h2>${t("Ready to see the results?")}</h2><p>${t("This closes voting and new ideas for everyone. You can then compare the results and choose the final gift.")}</p><button class="btn coral wide" data-action="confirm-close-vote">${t("Close voting")}</button>`);
 if(a==='confirm-close-vote'){await mutate('close-vote');$('#modal').close();toast(t("Voting is closed. The results are ready."));}
 if(a==='reveal')modal(`<h2>${t("Ready for the happy moment?")}</h2><p>${t("This opens the gift and card for anyone with the recipient link, even before the scheduled date.")}</p><button class="btn coral wide" data-action="confirm-reveal">${t("Yes, open the surprise")}</button>`);
 if(a==='confirm-reveal'){await mutate('reveal');$('#modal').close();toast(t("The surprise is open!"));}
 if(a==='refresh')await route();
 if(a==='delete')modal(`<h2>${t("Delete this room’s data?")}</h2><p>${t("This removes names, gift descriptions, ideas, votes, and messages. All access links stop working. This cannot be undone.")}</p><button class="btn coral wide" data-action="confirm-delete">${t("Delete room data")}</button>`);
 if(a==='confirm-delete'){await api('rooms/'+room.id+'/delete',{},session(room.id));localStorage.removeItem('fg:'+room.id);$('#modal').close();location.hash='';toast(t("Room data deleted."));}
  if(a==='privacy')modal(`<h2>${t("A little privacy. A lot of care.")}</h2><p>${t("We use your username to manage your rooms. We store a password hash and use a session cookie to keep you signed in.")}</p><p>${t("Family Gift stores names, gift descriptions, ideas, votes, card messages, payment instructions, contribution amounts, payment status, and submitted transfer details. Your member access key is stored in this browser.")}</p><p>${t("Anyone with an invitation can join. Joined members can see payment destinations, members, amounts, and statuses. Only the organizer sees submitted proof details. Keep invitations and personal access links private. Recipient links reveal only the final gift and card when they are ready.")}</p><p>${t("Money is sent outside Family Gift; the organizer confirms receipt manually. There are no advertising trackers or email collection. Product links open external sites. Organizers can delete room data from the room footer.")}</p>`);
 }catch(err){toast(errorMessage(err.message));b.disabled=false;}});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target;const b=f.querySelector('button[type="submit"],button');b.disabled=true;busy=true;const data=Object.fromEntries(new FormData(f));try{
 if(f.id==='account-form') {
   organizerAccount=(await api('account/'+f.dataset.mode,data)).account;
   const intent=accountIntent;
   accountIntent=null;
   if (!intent) {
     $('#modal').close();
     if(location.hash==='#my-rooms') await route(); else location.hash='#my-rooms';
     return;
   }
   if(room) renderRoom(); else home();
   if(intent==='create') createForm();
   else if(intent==='claim') await claimCurrentRoom();
 }
 if(f.id==='create-form'){data.revealAt=new Date(data.revealAt).toISOString();enter(await api('rooms',data));}
 if(f.id==='details-form'){
   await mutate('details',data);
   $('#modal').close();
   $('[data-action="edit-details"]')?.focus({ preventScroll:true });
   toast(t('Room details saved.'));
 }
 if(f.id==='idea-form'){await mutate('ideas',data);$('#modal').close();toast(t("One more lovely idea in the room."));}
 if(f.id==='method-form'){await mutate('method',data);$('#modal').close();tab='payments';renderRoom();toast(t("Payment method added."));}
 if(f.id==='payment-form'){await mutate('payment',data);$('#modal').close();tab='payments';renderRoom();toast(t("Payment details sent for organizer review."));}
 if(f.id==='pledge-form'){await mutate('pledge',data);$('#modal').close();toast(t("Your planned contribution is saved."));}
 if(f.id==='message-form'){await mutate('message',data);$('#modal').close();toast(t("Your note is tucked into the card."));}
 if(f.id==='join-form')enter(await api('rooms/'+f.dataset.id+'/join',data,f.dataset.key));
 if(f.id==='invite-form'){const u=new URL(data.link);if(!/^#join\/[a-f0-9]{16}\/[\w-]+$/.test(u.hash))throw new Error('Please paste a member invitation link.');$('#modal').close();location.hash=u.hash;}
 }catch(err){toast(errorMessage(err.message));b.disabled=false;}finally{busy=false;}});

function applyLanguage() {
  document.documentElement.lang = currentLanguage();
  $('.skip').textContent = t('Skip to content');
}

document.addEventListener('change', async event => {
  if (!event.target.matches('select[data-language]')) return;
  const inDialog = Boolean(event.target.closest('dialog'));
  const name = inDialog ? $('#join-form input[name="name"]')?.value : undefined;
  setLanguage(event.target.value);
  applyLanguage();
  const kind = location.hash.slice(1).split('/')[0];
  if (kind === 'room' && room) renderRoom();
  else if (kind === 'my-rooms' || kind === 'join' || kind === 'gift') await route();
  else home();
  if (name !== undefined && $('#join-form')) $('#join-form input[name="name"]').value = name;
  $(inDialog ? '#modal [data-language]' : '.site-header [data-language]')?.focus({ preventScroll: true });
});

applyLanguage();
try { organizerAccount = (await api('account')).account; } catch { organizerAccount = null; }
window.addEventListener('hashchange', route);
route();

$('#modal').addEventListener('change', event => {
  const select = event.target;
  if (!select.matches('#create-form select[name="currency"]')) return;
  const budget = select.form.elements.budget;
  budget.min = budget.step = currencyStep(select.value);
});
