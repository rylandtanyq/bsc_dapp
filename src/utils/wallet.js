export const BSC_CHAIN_ID = '0x38';

export const BSC_CHAIN_PARAMS = {
  chainId: BSC_CHAIN_ID,
  chainName: 'BNB Smart Chain',
  nativeCurrency: {
    name: 'BNB',
    symbol: 'BNB',
    decimals: 18,
  },
  rpcUrls: ['https://bsc-dataseed.binance.org/'],
  blockExplorerUrls: ['https://bscscan.com/'],
};

export const BSC_USDT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';
export const BSC_USTT_ADDRESS = '0x8F276D10a3fA848D2f29808bD70E52177a890bc0';

const BALANCE_OF_SELECTOR = '0x70a08231';
const DECIMALS_SELECTOR = '0x313ce567';

export function getEthereumProvider() {
  if (typeof window === 'undefined') return null;
  return window.ethereum || null;
}

export function formatAddress(value, start = 6, end = 4) {
  if (!value) return '';
  if (value.length <= start + end) return value;
  return `${value.slice(0, start)}...${value.slice(-end)}`;
}

export function isBscChain(chainId) {
  return String(chainId || '').toLowerCase() === BSC_CHAIN_ID;
}

export async function getAccounts(provider) {
  return provider.request({ method: 'eth_accounts' });
}

export async function requestAccounts(provider) {
  return provider.request({ method: 'eth_requestAccounts' });
}

export async function getChainId(provider) {
  return provider.request({ method: 'eth_chainId' });
}

export async function ensureBscChain(provider) {
  const currentChainId = await getChainId(provider);
  if (isBscChain(currentChainId)) return currentChainId;

  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: BSC_CHAIN_ID }],
    });
  } catch (error) {
    const code = error?.code || error?.data?.originalError?.code;
    if (Number(code) !== 4902) throw error;

    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [BSC_CHAIN_PARAMS],
    });
  }

  return getChainId(provider);
}

function encodeAddressParam(address) {
  return String(address || '').replace(/^0x/i, '').padStart(64, '0');
}

async function ethCall(provider, to, data) {
  return provider.request({
    method: 'eth_call',
    params: [{ to, data }, 'latest'],
  });
}

export async function readTokenDecimals(provider, tokenAddress = BSC_USDT_ADDRESS) {
  try {
    const result = await ethCall(provider, tokenAddress, DECIMALS_SELECTOR);
    return Number(BigInt(result || '0x12'));
  } catch {
    return 18;
  }
}

export function formatTokenAmount(value, decimals = 18, fractionDigits = 4) {
  const rawValue = BigInt(value || 0);
  const base = 10n ** BigInt(decimals);
  const whole = rawValue / base;
  const fraction = rawValue % base;

  if (fraction === 0n || fractionDigits <= 0) return whole.toString();

  const fractionText = fraction
    .toString()
    .padStart(decimals, '0')
    .slice(0, fractionDigits)
    .replace(/0+$/, '');

  return fractionText ? `${whole}.${fractionText}` : whole.toString();
}

export async function readTokenBalance(provider, account, tokenAddress = BSC_USDT_ADDRESS) {
  if (!account) {
    return {
      raw: 0n,
      decimals: 18,
      formatted: '0',
    };
  }

  const data = `${BALANCE_OF_SELECTOR}${encodeAddressParam(account)}`;
  const [balanceHex, decimals] = await Promise.all([
    ethCall(provider, tokenAddress, data),
    readTokenDecimals(provider, tokenAddress),
  ]);
  const raw = BigInt(balanceHex || '0x0');

  return {
    raw,
    decimals,
    formatted: formatTokenAmount(raw, decimals),
  };
}

export function getWalletErrorMessage(error) {
  const code = Number(error?.code || error?.data?.originalError?.code);

  if (code === 4001) return '用户取消了钱包授权';
  if (code === 4902) return '钱包还没有添加 BNB Smart Chain';
  if (code === -32002) return '钱包授权请求已打开，请在钱包里确认';

  return error?.message || '钱包连接失败，请稍后重试';
}
