import { BrowserProvider, Contract, formatUnits, parseUnits, isAddress, ZeroAddress } from "ethers";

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
