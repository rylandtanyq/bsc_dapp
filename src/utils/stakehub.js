import {
  BrowserProvider,
  Contract,
  ZeroAddress,
  formatUnits,
  isAddress,
  parseUnits,
} from 'ethers';
import stakeHubAbi from './abi.json';
import { queryPageStakeOrder } from './axios_url.js';
import {
  BSC_USDT_ADDRESS,
  ensureBscChain,
  getEthereumProvider,
  getWalletErrorMessage,
} from './wallet.js';
import { ensureSponsorBnbForGas } from './sponsor.js';

export const BSC_TT_ADDRESS = '0x22e50e891bd1aa710f509d09f1e74c32996c993b';
export const BSC_STAKEHUB_ADDRESS = '0xf0a901dcd9a07b26e00ea3d3a03ba1966c662e1d';
export const MIN_STAKE_AMOUNT = '1';
export const DEFAULT_STAKE_SLIPPAGE = 900n;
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

function getStakeLimitMethodNames(stakeType) {
  return isTtsStakeType(stakeType)
    ? {
      minimum: 'minimumStakeForTTAmount',
      maximum: 'maximumStakeForTTAmount',
    }
    : {
      minimum: 'minimumStakeForUSDTAmount',
      maximum: 'maximumStakeForUSDTAmount',
    };
}

function isTtsStakeType(stakeType) {
  return String(stakeType || '').toUpperCase() === TTS_SYMBOL || String(stakeType || '').toUpperCase() === 'TT';
}

function getNormalizedAmountInput(value) {
  return sanitizeAmountInput(value).replace(/\.$/, '');
}

function formatStakeLimitAmount(value, decimals) {
  return trimFormattedAmount(formatUnits(value, decimals));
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

function getStakeDeadline() {
  return BigInt(Math.floor(Date.now() / 1000)) + DEFAULT_STAKE_DEADLINE_WINDOW;
}

async function estimatePlannedGasLimit(gasItems) {
  let totalGasLimit = 0n;

  for (const item of gasItems) {
    try {
      totalGasLimit += BigInt(await item.estimateGas());
    } catch {
      totalGasLimit += BigInt(item.fallbackGasLimit || 0n);
    }
  }

  return totalGasLimit;
}

async function ensureAllowance(tokenContract, owner, amount, onProgress, currentAllowanceValue = null) {
  const currentAllowance = currentAllowanceValue ?? await tokenContract.allowance(owner, BSC_STAKEHUB_ADDRESS);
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

function getNormalizedStakeType(stakeType) {
  const numericStakeType = Number(stakeType);
  return Number.isFinite(numericStakeType) ? numericStakeType : STAKE_TYPE_USDT;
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

function getStakeOrderList(payload) {
  const result = payload?.result ?? payload ?? {};
  const pageContainer = [result?.page, result?.data, result].find(
    (value) => value && typeof value === 'object',
  ) || {};

  return [
    Array.isArray(pageContainer) ? pageContainer : null,
    pageContainer?.array,
    pageContainer?.records,
    pageContainer?.list,
    pageContainer?.rows,
    pageContainer?.items,
    result?.data,
    result?.array,
    result?.records,
    result?.list,
    result?.rows,
    result?.items,
  ].find(Array.isArray) || [];
}

function pickFirstNumber(...values) {
  for (const value of values) {
    const numericValue = Number(value);
    if (Number.isFinite(numericValue)) {
      return numericValue;
    }
  }

  return 0;
}

function normalizeStakeOrderPage(payload, fallbackPageNo, fallbackPageSize) {
  const result = payload?.result ?? payload ?? {};
  const pageContainer = [result?.page, result?.data, result].find(
    (value) => value && typeof value === 'object' && !Array.isArray(value),
  ) || {};
  const rawList = getStakeOrderList(payload);
  const pageNo = Math.max(1, pickFirstNumber(
    pageContainer?.currentPageNo,
    pageContainer?.requestPageNo,
    pageContainer?.pageNo,
    pageContainer?.pageNum,
    pageContainer?.current,
    result?.currentPageNo,
    result?.requestPageNo,
    result?.pageNo,
    fallbackPageNo,
  ));
  const pageSize = Math.max(1, pickFirstNumber(
    pageContainer?.currentPageSize,
    pageContainer?.requestPageSize,
    pageContainer?.pageSize,
    pageContainer?.size,
    result?.currentPageSize,
    result?.requestPageSize,
    result?.pageSize,
    fallbackPageSize,
  ));
  const total = pickFirstNumber(
    pageContainer?.totalAmount,
    pageContainer?.total,
    pageContainer?.totalCount,
    pageContainer?.count,
    result?.totalAmount,
    result?.total,
    result?.totalCount,
    rawList.length,
  );
  const totalPages = Math.max(
    1,
    pickFirstNumber(
      pageContainer?.totalPage,
      pageContainer?.pages,
      pageContainer?.totalPages,
      pageContainer?.pageCount,
      result?.totalPage,
      result?.pages,
      result?.totalPages,
      Math.ceil(total / pageSize),
    ),
  );

  return {
    list: rawList
      .map(normalizeStakeOrder)
      .sort((left, right) => right.orderNo - left.orderNo),
    total,
    pageNo,
    pageSize,
    totalPages,
  };
}

function normalizeTimestampSeconds(value) {
  if (value === undefined || value === null || value === '') {
    return 0;
  }

  if (Array.isArray(value)) {
    const [
      year,
      month = 1,
      day = 1,
      hour = 0,
      minute = 0,
      second = 0,
    ] = value.map(Number);

    if ([year, month, day, hour, minute, second].every(Number.isFinite)) {
      return Math.floor(new Date(year, month - 1, day, hour, minute, second).getTime() / 1000);
    }

    return 0;
  }

  if (typeof value === 'number') {
    return value > 100000000000 ? Math.floor(value / 1000) : Math.floor(value);
  }

  const textValue = String(value).trim();
  if (!textValue) {
    return 0;
  }

  const numericValue = Number(textValue);
  if (Number.isFinite(numericValue)) {
    return numericValue > 100000000000 ? Math.floor(numericValue / 1000) : Math.floor(numericValue);
  }

  const parsedTime = Date.parse(textValue);
  return Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : 0;
}

function formatDateTimeValue(value) {
  return formatDateTime(normalizeTimestampSeconds(value));
}

function formatApiAmount(value, fractionDigits = 6) {
  if (value === undefined || value === null || value === '') {
    return '0';
  }

  const textValue = String(value).trim();
  if (!textValue) {
    return '0';
  }

  if (/e/iu.test(textValue)) {
    const numericValue = Number(textValue);
    return Number.isFinite(numericValue)
      ? trimTrailingZeros(numericValue.toFixed(fractionDigits))
      : textValue;
  }

  return formatBalanceDisplay(textValue, fractionDigits);
}

function normalizeStakeOrder(order, index) {
  const stakeType = getNormalizedStakeType(order?.stakeType);
  const stakeStatus = Number(order?.stakeStatus ?? (order?.redeemed ? 1 : 0));
  const availableRedeemTime = normalizeTimestampSeconds(order?.availableRedeemTime);
  const stakeTime = normalizeTimestampSeconds(order?.stakeTime);
  const redeemedTime = normalizeTimestampSeconds(order?.redeemedTime);
  const orderNo = Number(order?.stakeOrderId ?? order?.orderNo ?? order?.id ?? index + 1);
  const inputStakeDays = Number(order?.inputStakeDays ?? order?.stakeDays ?? 0);

  return {
    id: order?.stakeOrderId ?? order?.orderNo ?? order?.id ?? `${order?.stakeAddress || 'stake'}-${index}`,
    orderNo,
    stakeOrderId: orderNo,
    stakeType,
    tokenSymbol: getStakeTokenSymbolByType(stakeType),
    stakeAddress: order?.stakeAddress || '',
    stakeAmount: formatApiAmount(order?.stakeAmount),
    stakeValue: formatApiAmount(order?.stakeValue),
    stakeDays: inputStakeDays,
    inputStakeDays,
    preFeeAmount: formatApiAmount(order?.preFeeAmount),
    addedTTAmount: formatApiAmount(order?.addedTTAmount),
    addedUSTTAmount: formatApiAmount(order?.addedUSTTAmount),
    liquidityTokenAmount: formatApiAmount(order?.liquidityTokenAmount, 6),
    associatedAddress: order?.associatedAddress || '',
    associatedRewardTokenAmount: formatApiAmount(order?.associatedRewardTokenAmount),
    interestValue: formatApiAmount(order?.interestValue),
    interestTokenAmount: formatApiAmount(order?.interestTokenAmount),
    redeemedUSDTAmount: formatApiAmount(order?.redeemedUSDTAmount),
    redeemedTTAmount: formatApiAmount(order?.redeemedTTAmount),
    stakeStatus,
    redeemStatus: stakeStatus,
    redeemed: Boolean(order?.redeemed) || stakeStatus === 1,
    statusText: getOrderStatusLabel(stakeStatus, availableRedeemTime),
    stakeTime,
    stakeTimeText: formatDateTimeValue(order?.stakeTime),
    availableRedeemTime,
    availableRedeemTimeText: formatDateTimeValue(order?.availableRedeemTime),
    redeemedTime,
    redeemedTimeText: formatDateTimeValue(order?.redeemedTime),
    createTimeText: formatDateTimeValue(order?.createTime),
    raw: order,
  };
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

export async function readDefaultStakeDays(provider = getEthereumProvider()) {
  if (!provider) {
    throw new Error('请在钱包内打开 DApp, 或安装支持 EIP-1193 的钱包');
  }

  const browserProvider = createBrowserProvider(provider);
  const stakeHubContract = createStakeHubContract(browserProvider);
  const defaultStakeDays = await stakeHubContract.stakeDays();

  return String(defaultStakeDays);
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
  const [usdtToken, ttToken] = await Promise.all([
    readTokenSnapshot(browserProvider, account, BSC_USDT_ADDRESS),
    readTokenSnapshot(browserProvider, account, BSC_TT_ADDRESS),
  ]);

  return {
    usdtBalance: usdtToken.formatted,
    ttBalance: ttToken.formatted,
    associateAddress: '',
  };
}

export async function readStakeOrderPage(account, options = {}) {
  const {
    requestPageNo = 1,
    requestPageSize = 100,
    stakeStatus,
    stakeType,
  } = options;

  if (!account) {
    return {
      list: [],
      total: 0,
      pageNo: requestPageNo,
      pageSize: requestPageSize,
      totalPages: 1,
    };
  }

  const queryParams = { address: account };

  if (stakeStatus !== undefined && stakeStatus !== null && stakeStatus !== '') {
    queryParams.stakeStatus = stakeStatus;
  }

  if (stakeType !== undefined && stakeType !== null && stakeType !== '') {
    queryParams.stakeType = stakeType;
  }

  const payload = await queryPageStakeOrder(
    { requestPageNo, requestPageSize },
    queryParams,
  );

  if (payload?.code !== undefined && Number(payload.code) !== 0) {
    throw new Error(payload?.errInfo || '质押记录获取失败');
  }

  return normalizeStakeOrderPage(payload, requestPageNo, requestPageSize);
}

export async function readStakeOrders(account, options = {}) {
  const pageData = await readStakeOrderPage(account, options);
  return pageData.list;
}

export async function submitStakeTransaction({
  stakeType,
  amountText,
  stakeDaysText,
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
  const stakeLimitMethodNames = getStakeLimitMethodNames(stakeType);
  const [
    decimalsValue,
    balanceRaw,
    minimumStakeAmount,
    maximumStakeAmount,
  ] = await Promise.all([
    tokenContract.decimals(),
    tokenContract.balanceOf(account),
    stakeHubContract[stakeLimitMethodNames.minimum](),
    stakeHubContract[stakeLimitMethodNames.maximum](),
  ]);

  const decimals = Number(decimalsValue);
  const normalizedAmountText = getNormalizedAmountInput(amountText);
  const normalizedStakeDays = Number(stakeDaysText);

  if (!normalizedAmountText) {
    throw new Error('请输入质押金额');
  }

  if (!Number.isInteger(normalizedStakeDays) || normalizedStakeDays <= 0 || normalizedStakeDays > 255) {
    throw new Error('请输入 1-255 天的质押时间');
  }

  const amount = parseUnits(normalizedAmountText, decimals);

  if (minimumStakeAmount > 0n && amount < minimumStakeAmount) {
    throw new Error(`最少质押 ${formatStakeLimitAmount(minimumStakeAmount, decimals)} ${stakeType}`);
  }

  if (maximumStakeAmount > 0n && amount > maximumStakeAmount) {
    throw new Error(`最多质押 ${formatStakeLimitAmount(maximumStakeAmount, decimals)} ${stakeType}`);
  }

  if (balanceRaw < amount) {
    throw new Error(`${stakeType} 余额不足`);
  }

  const inputAssociateAddress = normalizeAssociateAddress(associateAddress);
  const finalAssociateAddress = inputAssociateAddress;

  if (!finalAssociateAddress) {
    throw new Error('关联地址读取失败，请稍后再试');
  }

  if (finalAssociateAddress.toLowerCase() === account.toLowerCase()) {
    throw new Error('关联地址不能填写当前钱包地址');
  }

  const currentAllowance = await tokenContract.allowance(account, BSC_STAKEHUB_ADDRESS);
  const stakeMethodName = getStakeMethodName(stakeType);
  const getStakeArgs = () => [
    amount,
    normalizedStakeDays,
    finalAssociateAddress,
    DEFAULT_STAKE_SLIPPAGE,
    DEFAULT_STAKE_SLIPPAGE,
    DEFAULT_STAKE_SLIPPAGE,
    getStakeDeadline(),
  ];
  const plannedGasItems = [];

  if (currentAllowance < amount) {
    if (currentAllowance > 0n) {
      plannedGasItems.push({
        estimateGas: () => tokenContract.approve.estimateGas(BSC_STAKEHUB_ADDRESS, 0n),
        fallbackGasLimit: 70000n,
      });
    }

    plannedGasItems.push({
      estimateGas: () => tokenContract.approve.estimateGas(BSC_STAKEHUB_ADDRESS, amount),
      fallbackGasLimit: 70000n,
    });
  }

  plannedGasItems.push({
    estimateGas: () => stakeHubContract[stakeMethodName].estimateGas(...getStakeArgs()),
    fallbackGasLimit: 1200000n,
  });

  await ensureSponsorBnbForGas({
    provider: browserProvider,
    signer,
    account,
    sponsorTokenAddress: BSC_TT_ADDRESS,
    reservedSponsorTokenRaw: isTtsStakeType(stakeType) ? amount : 0n,
    estimateGas: () => estimatePlannedGasLimit(plannedGasItems),
    fallbackGasLimit: plannedGasItems.reduce(
      (totalGasLimit, item) => totalGasLimit + BigInt(item.fallbackGasLimit || 0n),
      0n,
    ),
    onProgress,
  });

  await ensureAllowance(tokenContract, account, amount, onProgress, currentAllowance);

  onProgress?.('提交质押中...');
  const tx = await stakeHubContract[stakeMethodName](
    ...getStakeArgs(),
  );

  onProgress?.('等待链上确认...');
  const receipt = await tx.wait();

  return {
    hash: receipt.hash,
    associateAddress: finalAssociateAddress,
  };
}

export async function submitRedeemTransaction({
  orderNo,
  onProgress,
}) {
  const provider = getEthereumProvider();

  if (!provider) {
    throw new Error('请在钱包内打开 DApp, 或安装支持 EIP-1193 的钱包');
  }

  const normalizedOrderNo = Number(orderNo);

  if (!Number.isInteger(normalizedOrderNo) || normalizedOrderNo <= 0) {
    throw new Error('质押订单编号无效');
  }

  onProgress?.('检查网络中...');
  await ensureBscChain(provider);

  const browserProvider = createBrowserProvider(provider);
  const signer = await browserProvider.getSigner();
  const stakeHubContract = createStakeHubContract(signer);

  onProgress?.('提交赎回中...');
  const tx = await stakeHubContract.redeem(
    normalizedOrderNo,
    DEFAULT_STAKE_SLIPPAGE,
    DEFAULT_STAKE_SLIPPAGE,
    DEFAULT_STAKE_SLIPPAGE,
    getStakeDeadline(),
  );

  onProgress?.('等待链上确认...');
  const receipt = await tx.wait();

  return {
    hash: receipt.hash,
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
  if (/Invalid order/iu.test(rawMessage)) {
    return '质押订单不存在';
  }
  if (/Order redeemed|already redeemed/iu.test(rawMessage)) {
    return '该质押订单已赎回';
  }
  if (/not.*mature|not.*expired|not.*available|redeem.*time/iu.test(rawMessage)) {
    return '质押未到期，暂不能赎回';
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
