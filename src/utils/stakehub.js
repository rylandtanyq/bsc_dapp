import {
  BrowserProvider,
  Contract,
  ZeroAddress,
  formatUnits,
  isAddress,
  parseUnits,
} from 'ethers';
import stakeHubAbi from './abi.json';
import {
  BSC_USDT_ADDRESS,
  ensureBscChain,
  getEthereumProvider,
  getWalletErrorMessage,
} from './wallet.js';

export const BSC_TT_ADDRESS = '0x03448C0ACd95b109F027E288f12e9A66A0a2Cf16';
export const BSC_STAKEHUB_ADDRESS = '0x4978b85734B4e445E4ee5dBE07da402d293e3b5E';
export const BSC_ASSETHUB_ADDRESS = '0x0E187d1A8a295b8D70A156959b0Faf0F998A3fEB';
export const MIN_STAKE_AMOUNT = '1';
export const DEFAULT_STAKE_SLIPPAGE = 1n;
export const DEFAULT_STAKE_DEADLINE_WINDOW = 60n;
export const ZERO_ADDRESS = ZeroAddress;
export const STAKE_TYPE_USDT = 0;
export const STAKE_TYPE_TT = 1;
export const TTS_SYMBOL = 'TTS';

const ERC20_ABI = [
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 value) returns (bool)',
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
];

function createBrowserProvider(provider) {
  return new BrowserProvider(provider);
}

function createStakeHubContract(runner) {
  return new Contract(BSC_STAKEHUB_ADDRESS, stakeHubAbi, runner);
}

function trimFormattedAmount(value) {
  const [wholePart = '0', fractionPart = ''] = String(value || '0').split('.');
  const normalizedWhole = wholePart.replace(/^0+(?=\d)/, '') || '0';
  const normalizedFraction = fractionPart.replace(/0+$/, '');

  return normalizedFraction ? `${normalizedWhole}.${normalizedFraction}` : normalizedWhole;
}

function getTokenAddress(stakeType) {
  return isTtsStakeType(stakeType) ? BSC_TT_ADDRESS : BSC_USDT_ADDRESS;
}

function getStakeMethodName(stakeType) {
  return isTtsStakeType(stakeType) ? 'stakeForTT' : 'stakeForUSDT';
}

function isTtsStakeType(stakeType) {
  return String(stakeType || '').toUpperCase() === TTS_SYMBOL || String(stakeType || '').toUpperCase() === 'TT';
}

function normalizeZeroAddress(value) {
  return String(value || '').toLowerCase() === ZeroAddress.toLowerCase() ? '' : value;
}

function getNormalizedAmountInput(value) {
  return sanitizeAmountInput(value).replace(/\.$/, '');
}

async function readTokenSnapshot(browserProvider, account, tokenAddress) {
  const tokenContract = new Contract(tokenAddress, ERC20_ABI, browserProvider);
  const [raw, decimalsValue] = await Promise.all([
    tokenContract.balanceOf(account),
    tokenContract.decimals(),
  ]);
  const decimals = Number(decimalsValue);

  return {
    raw,
    decimals,
    formatted: trimFormattedAmount(formatUnits(raw, decimals)),
  };
}

async function readTokenDecimals(browserProvider, tokenAddress) {
  const tokenContract = new Contract(tokenAddress, ERC20_ABI, browserProvider);
  const decimalsValue = await tokenContract.decimals();
  return Number(decimalsValue);
}

async function readBoundAssociateAddress(stakeHubContract, account) {
  const associateAddress = await stakeHubContract.getAssociateAddress(account);
  return normalizeZeroAddress(associateAddress);
}

function getStakeDeadline() {
  return BigInt(Math.floor(Date.now() / 1000)) + DEFAULT_STAKE_DEADLINE_WINDOW;
}

async function ensureAllowance(tokenContract, owner, amount, onProgress) {
  const currentAllowance = await tokenContract.allowance(owner, BSC_STAKEHUB_ADDRESS);
  if (currentAllowance >= amount) {
    return { approved: false };
  }

  if (currentAllowance > 0n) {
    onProgress?.('重置授权中...');
    const resetTx = await tokenContract.approve(BSC_STAKEHUB_ADDRESS, 0);
    await resetTx.wait();
  }

  onProgress?.('授权中...');
  const approveTx = await tokenContract.approve(BSC_STAKEHUB_ADDRESS, amount);
  await approveTx.wait();

  return {
    approved: true,
    approveHash: approveTx.hash,
  };
}

export function sanitizeAmountInput(value) {
  const sanitizedValue = String(value ?? '').replace(/[^\d.]/g, '');
  if (!sanitizedValue) return '';

  const hasDot = sanitizedValue.includes('.');
  const [wholePart = '', ...fractionParts] = sanitizedValue.split('.');
  const normalizedWhole = wholePart.replace(/^0+(?=\d)/, '') || (hasDot ? '0' : '');
  const normalizedFraction = fractionParts.join('').slice(0, 18);

  if (!hasDot) {
    return normalizedWhole || '0';
  }

  return `${normalizedWhole}.${normalizedFraction}`;
}

export function formatBalanceDisplay(value, fractionDigits = 4) {
  const [wholePart = '0', fractionPart = ''] = trimFormattedAmount(value).split('.');
  if (!fractionPart || fractionDigits <= 0) {
    return wholePart;
  }

  const shortFraction = fractionPart.slice(0, fractionDigits).replace(/0+$/, '');
  return shortFraction ? `${wholePart}.${shortFraction}` : wholePart;
}

export function getStakeTokenSymbol(isUsdtStake) {
  return isUsdtStake ? 'USDT' : TTS_SYMBOL;
}

function getStakeTokenSymbolByType(stakeType) {
  return Number(stakeType) === STAKE_TYPE_TT ? TTS_SYMBOL : 'USDT';
}

function formatDateTime(timestamp) {
  const time = Number(timestamp || 0);
  if (!time) return '--';

  const date = new Date(time * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function getOrderStatusLabel(redeemStatus, availableRedeemTime) {
  if (Number(redeemStatus) === 1) {
    return '已赎回';
  }

  if (Date.now() >= Number(availableRedeemTime || 0) * 1000) {
    return '可赎回';
  }

  return '锁仓中';
}

function trimTrailingZeros(value) {
  return String(value).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

export function normalizeAssociateAddress(value) {
  const nextValue = String(value || '').trim();
  if (!nextValue) return '';
  return isAddress(nextValue) ? nextValue : '';
}

export function isValidAssociateAddress(value) {
  if (!String(value || '').trim()) {
    return false;
  }

  return isAddress(String(value).trim());
}

export function formatAssociatedRewardRatio(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return '--';
  }

  return `${trimTrailingZeros(numericValue / 10)}%`;
}

export async function readAssociatedRewardRatio(provider) {
  if (!provider) {
    return null;
  }

  const browserProvider = createBrowserProvider(provider);
  const stakeHubContract = createStakeHubContract(browserProvider);
  return stakeHubContract.associatedRewardRatio();
}

export async function readStakeWalletData(provider, account) {
  if (!provider || !account) {
    return {
      usdtBalance: '0',
      ttBalance: '0',
      associateAddress: '',
    };
  }

  const browserProvider = createBrowserProvider(provider);
  const stakeHubContract = createStakeHubContract(browserProvider);
  const [usdtToken, ttToken, associateAddress] = await Promise.all([
    readTokenSnapshot(browserProvider, account, BSC_USDT_ADDRESS),
    readTokenSnapshot(browserProvider, account, BSC_TT_ADDRESS),
    readBoundAssociateAddress(stakeHubContract, account),
  ]);

  return {
    usdtBalance: usdtToken.formatted,
    ttBalance: ttToken.formatted,
    associateAddress,
  };
}

export async function readStakeOrders(provider, account) {
  if (!provider || !account) {
    return [];
  }

  const browserProvider = createBrowserProvider(provider);
  const stakeHubContract = createStakeHubContract(browserProvider);
  const [orders, usdtDecimals, ttDecimals] = await Promise.all([
    stakeHubContract.getStakeOrders(account),
    readTokenDecimals(browserProvider, BSC_USDT_ADDRESS),
    readTokenDecimals(browserProvider, BSC_TT_ADDRESS),
  ]);

  return [...orders]
    .map((order) => {
      const stakeType = Number(order.stakeType);
      const tokenSymbol = getStakeTokenSymbolByType(stakeType);
      const decimals = stakeType === STAKE_TYPE_TT ? ttDecimals : usdtDecimals;

      return {
        orderNo: Number(order.orderNo),
        stakeType,
        tokenSymbol,
        stakeAmount: trimFormattedAmount(formatUnits(order.stakeAmount, decimals)),
        liquidityTokenAmount: formatBalanceDisplay(formatUnits(order.liquidityTokenAmount, 18), 6),
        stakeDays: Number(order.stakeDays),
        redeemStatus: Number(order.redeemStatus),
        statusText: getOrderStatusLabel(order.redeemStatus, order.availableRedeemTime),
        stakeTime: Number(order.stakeTime),
        stakeTimeText: formatDateTime(order.stakeTime),
        availableRedeemTime: Number(order.availableRedeemTime),
        availableRedeemTimeText: formatDateTime(order.availableRedeemTime),
      };
    })
    .sort((left, right) => right.orderNo - left.orderNo);
}

export async function submitStakeTransaction({
  stakeType,
  amountText,
  associateAddress,
  onProgress,
}) {
  const provider = getEthereumProvider();

  if (!provider) {
    throw new Error('请在钱包内打开 DApp, 或安装支持 EIP-1193 的钱包');
  }

  onProgress?.('检查网络中...');
  await ensureBscChain(provider);

  const browserProvider = createBrowserProvider(provider);
  const signer = await browserProvider.getSigner();
  const account = await signer.getAddress();
  const tokenAddress = getTokenAddress(stakeType);
  const tokenContract = new Contract(tokenAddress, ERC20_ABI, signer);
  const stakeHubContract = createStakeHubContract(signer);
  const [decimalsValue, balanceRaw, boundAssociateAddress] = await Promise.all([
    tokenContract.decimals(),
    tokenContract.balanceOf(account),
    readBoundAssociateAddress(stakeHubContract, account),
  ]);

  const decimals = Number(decimalsValue);
  const normalizedAmountText = getNormalizedAmountInput(amountText);

  if (!normalizedAmountText) {
    throw new Error('请输入质押金额');
  }

  const amount = parseUnits(normalizedAmountText, decimals);
  const minimumAmount = parseUnits(MIN_STAKE_AMOUNT, decimals);

  if (amount < minimumAmount) {
    throw new Error(`最少质押 ${MIN_STAKE_AMOUNT} ${stakeType}`);
  }

  if (balanceRaw < amount) {
    throw new Error(`${stakeType} 余额不足`);
  }

  const inputAssociateAddress = normalizeAssociateAddress(associateAddress);
  const finalAssociateAddress = boundAssociateAddress || inputAssociateAddress;

  if (!finalAssociateAddress) {
    throw new Error('首次质押前请先填写关联地址');
  }

  if (
    !boundAssociateAddress &&
    finalAssociateAddress.toLowerCase() === account.toLowerCase()
  ) {
    throw new Error('关联地址不能填写当前钱包地址');
  }

  await ensureAllowance(tokenContract, account, amount, onProgress);

  onProgress?.('提交质押中...');
  const tx = await stakeHubContract[getStakeMethodName(stakeType)](
    amount,
    finalAssociateAddress,
    DEFAULT_STAKE_SLIPPAGE,
    DEFAULT_STAKE_SLIPPAGE,
    DEFAULT_STAKE_SLIPPAGE,
    getStakeDeadline(),
  );

  onProgress?.('等待链上确认...');
  const receipt = await tx.wait();

  return {
    hash: receipt.hash,
    associateAddress: finalAssociateAddress,
  };
}

export function getStakeErrorMessage(error) {
  const rawMessage =
    error?.reason ||
    error?.shortMessage ||
    error?.info?.error?.message ||
    error?.data?.message ||
    error?.message ||
    '';

  if (/user rejected|user denied|cancelled/iu.test(rawMessage)) {
    return '用户取消了钱包确认';
  }
  if (/Unmet minimum stake amount/iu.test(rawMessage)) {
    return `最少质押 ${MIN_STAKE_AMOUNT} 个代币`;
  }
  if (/Exceed maximum stake amount/iu.test(rawMessage)) {
    return '超过最大质押数量';
  }
  if (/Insufficient balance/iu.test(rawMessage)) {
    return '余额不足';
  }
  if (/Transfer failure/iu.test(rawMessage)) {
    return '代币转账失败，请稍后重试';
  }

  const sanitizedMessage = rawMessage
    .replace(/^execution reverted:\s*/iu, '')
    .replace(/^missing revert data.*$/iu, '')
    .trim();

  return sanitizedMessage || getWalletErrorMessage(error);
}
