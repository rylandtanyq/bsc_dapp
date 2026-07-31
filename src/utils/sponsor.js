import {
  Contract,
  Signature,
  formatEther,
  formatUnits,
  parseUnits,
} from 'ethers';
import { quoteBscSponsor, submitBscSponsor } from './axios_url.js';

const SPONSOR_TOKEN_DECIMALS = 18;
const MIN_QUOTE_TT_AMOUNT = parseUnits('0.01', SPONSOR_TOKEN_DECIMALS);
const GAS_COST_BUFFER_NUMERATOR = 13n;
const GAS_COST_BUFFER_DENOMINATOR = 10n;
const QUOTE_AMOUNT_BUFFER_NUMERATOR = 115n;
const QUOTE_AMOUNT_BUFFER_DENOMINATOR = 100n;
const MAX_QUOTE_ATTEMPTS = 5;
const FALLBACK_GAS_PRICE = parseUnits('5', 'gwei');

const ERC20_BALANCE_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
];

function trimFormattedAmount(value) {
  const [wholePart = '0', fractionPart = ''] = String(value || '0').split('.');
  const normalizedWhole = wholePart.replace(/^0+(?=\d)/, '') || '0';
  const normalizedFraction = fractionPart.replace(/0+$/, '');

  return normalizedFraction ? `${normalizedWhole}.${normalizedFraction}` : normalizedWhole;
}

function formatTokenAmount(value) {
  return trimFormattedAmount(formatUnits(value, SPONSOR_TOKEN_DECIMALS));
}

function normalizeApiResult(payload, fallbackMessage) {
  if (payload?.code !== undefined && Number(payload.code) !== 0) {
    throw new Error(payload?.errInfo || fallbackMessage);
  }

  return payload?.result ?? payload ?? {};
}

function parseJsonField(value, fieldName) {
  if (value && typeof value === 'object') {
    return value;
  }

  try {
    return JSON.parse(String(value || ''));
  } catch {
    throw new Error(`${fieldName} 解析失败`);
  }
}

function parseEtherAmount(value, fieldName) {
  try {
    return parseUnits(String(value || '0'), SPONSOR_TOKEN_DECIMALS);
  } catch {
    throw new Error(`${fieldName} 格式错误`);
  }
}

function getAddressKey(value) {
  return String(value || '').trim().toLowerCase();
}

function removeEip712DomainType(types) {
  const nextTypes = { ...(types || {}) };
  delete nextTypes.EIP712Domain;
  return nextTypes;
}

function getLikelyGasBalanceError(error) {
  const message = [
    error?.message,
    error?.shortMessage,
    error?.reason,
    error?.info?.error?.message,
    error?.data?.message,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return /insufficient funds|insufficient balance|not enough.*gas|gas required exceeds allowance/u.test(message);
}

async function estimateGasLimit(estimateGas, fallbackGasLimit) {
  try {
    const gasLimit = await estimateGas();
    return BigInt(gasLimit);
  } catch (error) {
    if (!fallbackGasLimit || !getLikelyGasBalanceError(error)) {
      throw error;
    }

    return BigInt(fallbackGasLimit);
  }
}

async function getGasPrice(provider) {
  const feeData = await provider.getFeeData();
  return BigInt(feeData.gasPrice ?? feeData.maxFeePerGas ?? FALLBACK_GAS_PRICE);
}

function applyGasBuffer(value) {
  return (value * GAS_COST_BUFFER_NUMERATOR + GAS_COST_BUFFER_DENOMINATOR - 1n) / GAS_COST_BUFFER_DENOMINATOR;
}

function getNextQuoteAmount(currentAmount, requiredBnbRaw, bnbOutRaw) {
  if (bnbOutRaw <= 0n) {
    return currentAmount * 2n;
  }

  const estimatedAmount = (
    currentAmount *
    requiredBnbRaw *
    QUOTE_AMOUNT_BUFFER_NUMERATOR
  ) / (bnbOutRaw * QUOTE_AMOUNT_BUFFER_DENOMINATOR) + 1n;

  return estimatedAmount > currentAmount ? estimatedAmount : currentAmount * 2n;
}

async function getSponsorQuote({
  account,
  requiredBnbRaw,
  availableSponsorTokenRaw,
  sponsorTokenAddress,
  allowPartial = false,
  onProgress,
}) {
  let quoteAmount = availableSponsorTokenRaw > 0n && availableSponsorTokenRaw < MIN_QUOTE_TT_AMOUNT
    ? availableSponsorTokenRaw
    : MIN_QUOTE_TT_AMOUNT;
  let lastBnbOutRaw = 0n;

  for (let attempt = 0; attempt < MAX_QUOTE_ATTEMPTS; attempt += 1) {
    if (availableSponsorTokenRaw > 0n && quoteAmount > availableSponsorTokenRaw) {
      quoteAmount = availableSponsorTokenRaw;
    }

    const ttAmount = formatTokenAmount(quoteAmount);
    const quotePayload = await quoteBscSponsor({
      applicantAddress: account,
      ttAmount,
    });
    const quote = normalizeApiResult(quotePayload, '代付报价失败');

    if (
      quote?.applicantAddress &&
      getAddressKey(quote.applicantAddress) !== getAddressKey(account)
    ) {
      throw new Error('代付报价钱包地址不一致');
    }

    if (
      quote?.tokenAddress &&
      sponsorTokenAddress &&
      getAddressKey(quote.tokenAddress) !== getAddressKey(sponsorTokenAddress)
    ) {
      throw new Error('代付 token 地址不一致');
    }

    const bnbOutRaw = parseEtherAmount(quote.bnbOutEther, '代付 BNB 数量');
    const confirmedTtAmountRaw = parseEtherAmount(quote.ttAmount || ttAmount, '代付 TTS 数量');
    lastBnbOutRaw = bnbOutRaw;

    if (availableSponsorTokenRaw > 0n && confirmedTtAmountRaw > availableSponsorTokenRaw) {
      throw new Error(`TTS 余额不足，代付需要 ${formatTokenAmount(confirmedTtAmountRaw)} TTS`);
    }

    if (bnbOutRaw >= requiredBnbRaw) {
      return {
        ...quote,
        ttAmount: quote.ttAmount || ttAmount,
        ttAmountRaw: confirmedTtAmountRaw,
        bnbOutRaw,
      };
    }

    if (quoteAmount >= availableSponsorTokenRaw) {
      if (allowPartial && bnbOutRaw > 0n) {
        return {
          ...quote,
          ttAmount: quote.ttAmount || ttAmount,
          ttAmountRaw: confirmedTtAmountRaw,
          bnbOutRaw,
        };
      }

      throw new Error(`TTS 余额不足，代付至少需要约 ${formatTokenAmount(quoteAmount)} TTS`);
    }

    quoteAmount = getNextQuoteAmount(quoteAmount, requiredBnbRaw, bnbOutRaw);
    onProgress?.(`代付报价不足，重新报价中...`);
  }

  throw new Error(`代付报价不足，预计换出 ${trimFormattedAmount(formatEther(lastBnbOutRaw))} BNB`);
}

async function signSponsorPermit(signer, quote) {
  const typedData = quote?.permitTypedData || {};
  const types = removeEip712DomainType(parseJsonField(typedData.typesJson, 'EIP-712 types'));
  const domain = parseJsonField(typedData.domainJson, 'EIP-712 domain');
  const message = parseJsonField(typedData.messageJson, 'EIP-712 message');
  const signatureHex = await signer.signTypedData(domain, types, message);
  const signature = Signature.from(signatureHex);

  return {
    v: signature.v,
    r: signature.r,
    s: signature.s,
  };
}

async function submitSponsorPermit({
  account,
  signer,
  quote,
  onProgress,
}) {
  onProgress?.('请确认代付签名...');
  const signature = await signSponsorPermit(signer, quote);

  onProgress?.('提交代付中...');
  const submitPayload = await submitBscSponsor({
    applicantAddress: account,
    ttAmount: quote.ttAmount,
    deadline: Number(quote.deadline),
    ...signature,
  });
  const submitResult = normalizeApiResult(submitPayload, '代付提交失败');

  if (!submitResult?.txHash) {
    throw new Error('代付交易哈希为空');
  }

  return submitResult;
}

export async function ensureSponsorBnbForGas({
  provider,
  signer,
  account,
  sponsorTokenAddress,
  reservedSponsorTokenRaw = 0n,
  estimateGas,
  fallbackGasLimit,
  onProgress,
}) {
  if (!provider || !signer || !account || !sponsorTokenAddress || typeof estimateGas !== 'function') {
    return { sponsored: false };
  }

  const gasLimit = await estimateGasLimit(estimateGas, fallbackGasLimit);
  const gasPrice = await getGasPrice(provider);
  const requiredBnbRaw = applyGasBuffer(gasLimit * gasPrice);
  const currentBnbRaw = await provider.getBalance(account);
  const sponsorTokenContract = new Contract(sponsorTokenAddress, ERC20_BALANCE_ABI, provider);
  const sponsorTokenBalanceRaw = await sponsorTokenContract.balanceOf(account);
  const availableSponsorTokenRaw = sponsorTokenBalanceRaw > reservedSponsorTokenRaw
    ? sponsorTokenBalanceRaw - reservedSponsorTokenRaw
    : 0n;

  if (availableSponsorTokenRaw <= 0n) {
    if (currentBnbRaw >= requiredBnbRaw) {
      return { sponsored: false };
    }

    throw new Error('TTS 余额不足，且 BNB 不足以支付 gas');
  }

  onProgress?.('使用 TTS 抵扣 gas...');
  const quote = await getSponsorQuote({
    account,
    requiredBnbRaw,
    availableSponsorTokenRaw,
    sponsorTokenAddress,
    allowPartial: true,
    onProgress,
  });
  const sponsorResult = await submitSponsorPermit({
    account,
    signer,
    quote,
    onProgress,
  });

  onProgress?.('等待代付上链...');
  await provider.waitForTransaction(sponsorResult.txHash, 1);

  const nextBnbRaw = await provider.getBalance(account);
  if (nextBnbRaw < requiredBnbRaw) {
    throw new Error('代付已确认，但 BNB 仍不足以支付 gas');
  }

  return {
    sponsored: true,
    hash: sponsorResult.txHash,
    ttAmount: quote.ttAmount,
    bnbOutEther: quote.bnbOutEther,
  };
}
