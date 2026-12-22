import { BrowserProvider, Contract, formatUnits, parseUnits, isAddress, ZeroAddress } from "ethers";
import "./style.css";

const ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function transferFrom(address from,address to,uint256 amount) returns (bool)"
];

const NETWORKS = {
  31337: { name: "Hardhat Local", explorer: null },
  11155111: { name: "Sepolia", explorer: "https://sepolia.etherscan.io" }
};

let provider, signer, account, contract, config;
let receiptLog = [];

const app = document.querySelector("#app");
app.innerHTML = `
  <aside class="sidebar">
    <div class="brand"><div class="brand-mark">S</div><div><strong>SST</strong><span>Skill Ledger</span></div></div>
    <nav>
      <button class="nav-link active" data-page="pathway">Skill pathway</button>
      <button class="nav-link" data-page="award">Award credits</button>
      <button class="nav-link" data-page="dashboard">Learner dashboard</button>
      <button class="nav-link" data-page="allowance">Trainer allowance</button>
    </nav>
    <div class="network-state"><span class="dot"></span><span id="side-network">Wallet disconnected</span></div>
  </aside>
  <main>
    <header>
      <button class="mobile-menu" id="mobile-menu" aria-label="Open navigation">Menu</button>
      <div><p class="eyebrow">STUDENT REWARD DEMO</p><h1 id="page-title">Skill pathway</h1></div>
      <button class="wallet-button" id="wallet-button">Connect wallet</button>
    </header>
    <section class="wallet-strip">
      <div><span>Connected account</span><strong id="account">Not connected</strong></div>
      <div><span>Network</span><strong id="network">-</strong></div>
      <button class="text-button hidden" id="disconnect">Disconnect</button>
    </section>

    <section class="page active" id="pathway">
      <div class="page-heading"><div><p class="eyebrow">LEARNING JOURNEY</p><h2>Choose a milestone</h2></div><span class="demo-pill">Demo activity only</span></div>
      <div class="milestone-grid">
        ${["Practice","Project","Mentoring"].map((name,i)=>`
          <button class="milestone-card" data-milestone="${name}" data-index="${i}">
            <span class="step">0${i+1}</span><span class="milestone-icon">${["P","R","M"][i]}</span>
            <h3>${name}</h3><p>${["Complete a guided practice session","Submit a practical project","Support a peer session"][i]}</p>
            <div class="reward-row"><span>Reward</span><strong>10 SST</strong></div>
          </button>`).join("")}
      </div>
      <div class="receipt-card" id="milestone-receipt">
        <div><span class="eyebrow">MILESTONE RECEIPT</span><h3>No award confirmed yet</h3><p>Select a milestone and confirm an award.</p></div>
        <button class="secondary-button" data-go="award">Open award flow</button>
      </div>
    </section>

    <section class="page" id="award">
      <div class="page-heading"><div><p class="eyebrow">TREASURY ACTION</p><h2>Award credits</h2></div></div>
      <div class="split-layout">
        <form class="panel" id="award-form">
          <label>Milestone<select id="award-milestone"><option>Practice</option><option>Project</option><option>Mentoring</option></select></label>
          <label>Learner wallet preview<input id="award-address" placeholder="0x..." autocomplete="off"></label>
          <label>Reward amount<input id="award-amount" type="number" min="0.000000000000000001" step="any" value="10"></label>
          <div class="summary-row"><span>Selected reward</span><strong id="award-preview">10 SST</strong></div>
          <div class="form-actions"><button type="button" class="secondary-button" id="award-cancel">Cancel</button><button class="primary-button" type="submit">Confirm award</button></div>
        </form>
        <div class="panel preview-panel"><span class="eyebrow">AWARD RECEIPT</span><div id="award-status" class="empty-state">Nothing confirmed</div></div>
      </div>
    </section>

    <section class="page" id="dashboard">
      <div class="page-heading"><div><p class="eyebrow">TOKEN LEDGER</p><h2>Learner dashboard</h2></div></div>
      <div class="metric-grid">
        <article><span>Token name</span><strong id="token-name">-</strong></article>
        <article><span>Symbol</span><strong id="token-symbol">-</strong></article>
        <article><span>Total supply</span><strong id="token-supply">-</strong></article>
        <article class="accent"><span>Connected balance</span><strong id="token-balance">-</strong></article>
      </div>
      <div class="split-layout dashboard-grid">
        <form class="panel" id="lookup-form"><h3>Balance lookup</h3><label>Wallet address<input id="lookup-address" placeholder="0x..."></label><button class="primary-button" type="submit">Look up balance</button><div class="lookup-result" id="lookup-result">Enter an address</div></form>
        <form class="panel" id="transfer-form"><h3>Transfer SST</h3><label>Destination<input id="transfer-address" placeholder="0x..."></label><label>Amount<input id="transfer-amount" type="number" min="0.000000000000000001" step="any" placeholder="0.00"></label><button class="primary-button" type="submit">Transfer</button></form>
      </div>
    </section>

    <section class="page" id="allowance">
      <div class="page-heading"><div><p class="eyebrow">DELEGATED SPENDING</p><h2>Trainer allowance</h2></div></div>
      <div class="split-layout">
        <form class="panel" id="approve-form"><h3>Approve spender</h3><label>Trainer / delegate<input id="approve-address" placeholder="0x..."></label><label>Allowance (SST)<input id="approve-amount" type="number" min="0" step="any" placeholder="50"></label><button class="primary-button" type="submit">Approve</button></form>
        <form class="panel" id="allowance-form"><h3>Allowance lookup</h3><label>Owner<input id="allowance-owner" placeholder="0x..."></label><label>Spender<input id="allowance-spender" placeholder="0x..."></label><button class="primary-button" type="submit">Check allowance</button><div class="lookup-result" id="allowance-result">No allowance checked</div></form>
        <form class="panel" id="transfer-from-form"><h3>Send delegated tokens</h3><label>Owner treasury<input id="from-address" placeholder="0x..."></label><label>Recipient<input id="from-recipient" placeholder="0x..."></label><label>Amount<input id="from-amount" type="number" min="0.000000000000000001" step="any" placeholder="30"></label><button class="primary-button" type="submit">Send from allowance</button></form>
        <form class="panel" id="revoke-form"><h3>Revoke allowance</h3><label>Trainer / delegate<input id="revoke-address" placeholder="0x..."></label><button class="danger-button" type="submit">Revoke allowance</button></form>
      </div>
    </section>

    <section class="activity" id="activity"><div class="activity-head"><h3>Transaction activity</h3><button class="text-button" id="clear-log">Clear</button></div><div id="activity-list"><div class="empty-log">No transactions yet</div></div></section>
  </main>
  <div id="toast" role="status"></div>
`;

async function loadConfig() {
  const response = await fetch("/contract-config.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Contract configuration could not be loaded");
  config = await response.json();
  if (!config.address || !isAddress(config.address)) {
    throw new Error("Stale or missing contract configuration. Deploy and regenerate contract-config.json.");
  }
}

function toast(message, type = "info") {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.className = `show ${type}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.className = "", 5000);
}

function addActivity(title, state, hash, detail = "") {
  receiptLog.unshift({ title, state, hash, detail, time: new Date().toLocaleTimeString() });
  const list = document.querySelector("#activity-list");
  list.innerHTML = receiptLog.map(item => `
    <article class="log-item ${item.state}">
      <div class="log-state">${item.state}</div><div><strong>${item.title}</strong><span>${item.detail || item.time}</span></div>
      ${item.hash ? `<a href="${getExplorer()}/tx/${item.hash}" target="_blank" rel="noopener">${item.hash.slice(0,10)}...${item.hash.slice(-8)}</a>` : ""}
    </article>`).join("");
}

function getExplorer() {
  return NETWORKS[config?.chainId]?.explorer || NETWORKS[Number(config?.chainId)]?.explorer;
}

async function ensureWallet() {
  if (!window.ethereum) throw new Error("MetaMask is not installed.");
  if (!provider) provider = new BrowserProvider(window.ethereum);
  if (!contract) contract = new Contract(config.address, ABI, await provider.getSigner());
  return true;
}

async function checkNetwork() {
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);
  if (chainId !== config.chainId) throw new Error(`Incorrect network. Switch to ${NETWORKS[config.chainId]?.name || config.chainId}.`);
  return chainId;
}

async function refresh() {
  if (!account || !provider || !config.address) return;
  try {
    await checkNetwork();
    const readContract = new Contract(config.address, ABI, provider);
    const [name, symbol, supply, balance] = await Promise.all([
      readContract.name(), readContract.symbol(), readContract.totalSupply(), readContract.balanceOf(account)
    ]);
    document.querySelector("#token-name").textContent = name;
    document.querySelector("#token-symbol").textContent = symbol;
    document.querySelector("#token-supply").textContent = `${formatUnits(supply, 18)} SST`;
    document.querySelector("#token-balance").textContent = `${formatUnits(balance, 18)} SST`;
  } catch (error) {
    toast(error.reason || error.message, "error");
  }
}

async function connectWallet() {
  try {
    await ensureWallet();
    await loadConfig();
    await ensureWallet();
    const accounts = await provider.send("eth_requestAccounts", []);
    account = accounts[0];
    signer = await provider.getSigner();
    contract = new Contract(config.address, ABI, signer);
    updateWallet();
    await refresh();
  } catch (error) {
    toast(error.reason || error.message, "error");
  }
}

function updateWallet() {
  const networkName = account && provider ? "Checking..." : "-";
  document.querySelector("#account").textContent = account || "Not connected";
  document.querySelector("#network").textContent = networkName;
  document.querySelector("#wallet-button").textContent = account ? "Connected" : "Connect wallet";
  document.querySelector("#disconnect").classList.toggle("hidden", !account);
  document.querySelector("#side-network").textContent = account ? "Wallet connected" : "Wallet disconnected";
  if (account) provider.getNetwork().then(n => {
    const chainId = Number(n.chainId);
    const name = NETWORKS[chainId]?.name || `Chain ${chainId}`;
    document.querySelector("#network").textContent = name;
  });
}

async function executeWrite(title, action) {
  try {
    await ensureWallet();
    await checkNetwork();
    addActivity(title, "pending", "", "Waiting for wallet confirmation");
    const tx = await action();
    addActivity(title, "pending", tx.hash, "Transaction submitted");
    const receipt = await tx.wait();
    addActivity(title, "confirmed", tx.hash, `Block ${receipt.blockNumber}`);
    await refresh();
    toast(`${title} confirmed`, "success");
    return tx;
  } catch (error) {
    const rejected = error.code === 4001 || error.code === "ACTION_REJECTED";
    const message = rejected ? "Wallet rejection" : (error.reason || error.shortMessage || error.message);
    addActivity(title, rejected ? "rejected" : "error", "", message);
    toast(message, "error");
    throw error;
  }
}

function validateAmount(input) {
  const amount = String(input).trim();
  if (!amount || Number(amount) <= 0) throw new Error("Enter an amount greater than zero.");
  try { return parseUnits(amount, 18); } catch { throw new Error("Invalid token amount."); }
}

function validateAddress(value, label = "Address") {
  if (!isAddress(value)) throw new Error(`${label} is invalid.`);
  if (value === ZeroAddress) throw new Error(`${label} cannot be the zero address.`);
  return value;
}

document.querySelector("#wallet-button").addEventListener("click", connectWallet);
document.querySelector("#disconnect").addEventListener("click", () => {
  provider = signer = account = contract = null;
  updateWallet();
  document.querySelector("#token-balance").textContent = "-";
  toast("Wallet disconnected");
});

window.ethereum?.on("accountsChanged", (accounts) => {
  account = accounts[0] || null;
  contract = account ? new Contract(config.address, ABI, new BrowserProvider(window.ethereum)) : null;
  updateWallet();
  refresh();
  toast(account ? "Account changed" : "Wallet disconnected");
});
window.ethereum?.on("chainChanged", () => window.location.reload());

document.querySelectorAll(".nav-link").forEach(button => button.addEventListener("click", () => openPage(button.dataset.page)));
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => openPage(button.dataset.go)));
document.querySelectorAll(".milestone-card").forEach(card => card.addEventListener("click", () => {
  document.querySelector("#award-milestone").value = card.dataset.milestone;
  openPage("award");
}));

function openPage(name) {
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === name));
  document.querySelectorAll(".nav-link").forEach(n => n.classList.toggle("active", n.dataset.page === name));
  document.querySelector("#page-title").textContent = name === "allowance" ? "Trainer allowance" : name === "award" ? "Award credits" : name === "dashboard" ? "Learner dashboard" : "Skill pathway";
  document.querySelector(".sidebar").classList.remove("open");
}
document.querySelector("#mobile-menu").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
document.querySelector("#clear-log").addEventListener("click", () => { receiptLog = []; document.querySelector("#activity-list").innerHTML = '<div class="empty-log">No transactions yet</div>'; });

document.querySelector("#award-amount").addEventListener("input", e => document.querySelector("#award-preview").textContent = `${e.target.value || "0"} SST`);
document.querySelector("#award-cancel").addEventListener("click", () => {
  document.querySelector("#award-status").innerHTML = '<div class="empty-state">Award cancelled. No transfer was made.</div>';
  toast("Award cancelled");
});
document.querySelector("#award-form").addEventListener("submit", async e => {
  e.preventEvent?.();
  e.preventDefault();
  try {
    await ensureWallet();
    const address = validateAddress(document.querySelector("#award-address").value.trim(), "Learner wallet");
    const amount = validateAmount(document.querySelector("#award-amount").value);
    const milestone = document.querySelector("#award-milestone").value;
    const tx = await executeWrite(`${milestone} milestone award`, () => contract.transfer(address, amount));
    const formatted = formatUnits(amount, 18);
    document.querySelector("#award-status").innerHTML = `<strong>${milestone} · ${formatted} SST</strong><span>Confirmed for ${address}</span><a href="${getExplorer()}/tx/${tx.hash}" target="_blank" rel="noopener">View transaction</a>`;
    document.querySelector("#milestone-receipt").innerHTML = `<div><span class="eyebrow">MILESTONE RECEIPT</span><h3>${milestone} · ${formatted} SST confirmed</h3><p>${address}</p></div><a class="secondary-button" href="${getExplorer()}/tx/${tx.hash}" target="_blank" rel="noopener">View receipt</a>`;
  } catch (error) { if (!error.code) toast(error.message, "error"); }
});

document.querySelector("#lookup-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await ensureWallet();
    await checkNetwork();
    const address = validateAddress(document.querySelector("#lookup-address").value.trim());
    const balance = await new Contract(config.address, ABI, provider).balanceOf(address);
    document.querySelector("#lookup-result").textContent = `${formatUnits(balance, 18)} SST`;
  } catch (error) { toast(error.reason || error.message, "error"); }
});

document.querySelector("#transfer-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const address = validateAddress(document.querySelector("#transfer-address").value.trim(), "Destination");
    const amount = validateAmount(document.querySelector("#transfer-amount").value);
    await executeWrite("SST transfer", () => contract.transfer(address, amount));
  } catch (error) { if (!error.code) toast(error.message, "error"); }
});

document.querySelector("#approve-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const spender = validateAddress(document.querySelector("#approve-address").value.trim(), "Spender");
    const amount = validateAmount(document.querySelector("#approve-amount").value);
    await executeWrite("Allowance approval", () => contract.approve(spender, amount));
  } catch (error) { if (!error.code) toast(error.message, "error"); }
});

document.querySelector("#allowance-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await ensureWallet();
    await checkNetwork();
    const owner = validateAddress(document.querySelector("#allowance-owner").value.trim(), "Owner");
    const spender = validateAddress(document.querySelector("#allowance-spender").value.trim(), "Spender");
    const result = await new Contract(config.address, ABI, provider).allowance(owner, spender);
    document.querySelector("#allowance-result").textContent = `${formatUnits(result, 18)} SST`;
  } catch (error) { toast(error.reason || error.message, "error"); }
});

document.querySelector("#transfer-from-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const owner = validateAddress(document.querySelector("#from-address").value.trim(), "Owner");
    const recipient = validateAddress(document.querySelector("#from-recipient").value.trim(), "Recipient");
    const amount = validateAmount(document.querySelector("#from-amount").value);
    await executeWrite("Delegated transfer", () => contract.transferFrom(owner, recipient, amount));
  } catch (error) { if (!error.code) toast(error.message, "error"); }
});

document.querySelector("#revoke-form").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const spender = validateAddress(document.querySelector("#revoke-address").value.trim(), "Spender");
    await executeWrite("Allowance revocation", () => contract.approve(spender, 0));
  } catch (error) { if (!error.code) toast(error.message, "error"); }
});

loadConfig().then(() => refresh()).catch(error => toast(error.message, "error"));
