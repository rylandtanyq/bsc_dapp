import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import Styles from './index.module.scss';
import DaylyIncomeImg from '../../assets/image/daily_income_img.png';
import USDT from '../../assets/image/usdt.png';
import TTSIcon from '../../assets/image/tts.jpg';
import { useWallet } from '../../hooks/useWallet.js';
import {
  formatBalanceDisplay,
  getStakeErrorMessage,
  getStakeTokenSymbol,
  normalizeAssociateAddress,
  readDefaultStakeDays,
  readStakeOrders,
  sanitizeAmountInput,
  submitRedeemTransaction,
  submitStakeTransaction,
} from '../../utils/stakehub.js';
import { meInfo } from '../../utils/axios_url.js';
import {
  getMemberAuthErrorMessage,
  normalizeAssociatedValue,
  writeStoredAssociateAddress,
} from '../../utils/member.js';

const SPECIAL_MEMBER_STAKE_DAYS = '180';

function getInviteAssociateAddress() {
  if (typeof window === 'undefined') {
    return '';
  }

  const searchParams = new URLSearchParams(window.location.search);
  const searchCode = normalizeAssociatedValue(searchParams.get('code'));
  if (searchCode) return searchCode;

  const hashQuery = window.location.hash.includes('?')
    ? window.location.hash.slice(window.location.hash.indexOf('?'))
    : '';
  const hashParams = new URLSearchParams(hashQuery);
  return normalizeAssociatedValue(hashParams.get('code'));
}

function formatStakeCountdown(availableRedeemTime, nowSeconds) {
  const remainingSeconds = Math.max(Number(availableRedeemTime || 0) - nowSeconds, 0);
  if (!remainingSeconds) {
    return '已到期';
  }

  const days = Math.floor(remainingSeconds / 86400);
  const hours = Math.floor((remainingSeconds % 86400) / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  const timeText = [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');

  return days > 0 ? `${days}天 ${timeText}` : timeText;
}

function isStakeOrderRedeemable(order, nowSeconds) {
  const availableRedeemTime = Number(order?.availableRedeemTime || 0);
  return availableRedeemTime > 0 && availableRedeemTime <= nowSeconds;
}

function sanitizeStakeDaysInput(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 3);
}

function normalizeMeInfoPayload(payload) {
  if (payload?.code !== undefined && Number(payload.code) !== 0) {
    throw new Error(payload?.errInfo || '用户信息读取失败');
  }

  return payload?.result ?? payload ?? null;
}

function Index() {
  const navigate = useNavigate();
  const inviteAssociateAddress = getInviteAssociateAddress();
  const [coin, setCoin] = useState(true);
  const [inputValue, setInputValue] = useState('');
  const [associateInputState, setAssociateInputState] = useState({
    account: '',
    value: inviteAssociateAddress,
  });
  const [associateModalError, setAssociateModalError] = useState('');
  const [associateConfirmLoading, setAssociateConfirmLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitStatus, setSubmitStatus] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitHash, setSubmitHash] = useState('');
  const [activeStakeOrders, setActiveStakeOrders] = useState([]);
  const [activeStakeOrdersLoading, setActiveStakeOrdersLoading] = useState(false);
  const [activeStakeOrdersError, setActiveStakeOrdersError] = useState('');
  const [redeemLoadingOrderNo, setRedeemLoadingOrderNo] = useState('');
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1000));
  const [memberInfo, setMemberInfo] = useState(null);
  const [memberInfoLoading, setMemberInfoLoading] = useState(false);
  const [memberInfoError, setMemberInfoError] = useState('');
  const [defaultStakeDays, setDefaultStakeDays] = useState('');
  const [defaultStakeDaysLoading, setDefaultStakeDaysLoading] = useState(false);
  const [defaultStakeDaysError, setDefaultStakeDaysError] = useState('');
  const {
    account,
    isBsc,
    usdtBalance,
    ttBalance,
    memberAuth,
    memberAuthLoading,
    memberNeedsAssociateAddress,
    loading: walletLoading,
    error: walletError,
    authenticateMemberWithAssociateAddress,
    connect,
    refresh,
  } = useWallet();

  const currentTokenSymbol = getStakeTokenSymbol(coin);
  const currentTokenBalance = coin ? usdtBalance : ttBalance;
  const currentBalanceText = formatBalanceDisplay(currentTokenBalance || '0');
  const accountKey = String(account || '').toLowerCase();
  const needsMemberAssociateAddress = Boolean(account && isBsc && memberNeedsAssociateAddress);
  const hasInviteAssociateAddress = Boolean(inviteAssociateAddress);
  const currentAssociateInput = (
    accountKey &&
    String(associateInputState.account || '').toLowerCase() === accountKey
  )
    ? associateInputState.value
    : inviteAssociateAddress;
  const memberToken = memberAuth?.token || '';
  const memberType = Number(memberInfo?.memberType);
  const displayedStakeDays = Number.isFinite(memberType) && memberType !== 0
    ? SPECIAL_MEMBER_STAKE_DAYS
    : defaultStakeDays || '30';
  const associateModalVisible = Boolean(
    account &&
    isBsc &&
    !walletLoading &&
    needsMemberAssociateAddress,
  );

  const balanceText = account
    ? isBsc
      ? walletLoading
        ? '查询中...'
        : `${currentBalanceText} ${currentTokenSymbol}`
      : '请切换到 BSC'
    : '请先连接钱包';

  const stakeButtonText = submitLoading
    ? submitStatus || '处理中...'
    : account
      ? isBsc
        ? `去质押 ${currentTokenSymbol}`
        : '切换到 BSC'
      : '连接钱包后质押';
  const transactionLoading = submitLoading || Boolean(redeemLoadingOrderNo);
  const stakeConfigLoading = Boolean(
    account &&
    isBsc &&
    (
      memberAuthLoading ||
      memberInfoLoading ||
      defaultStakeDaysLoading
    ),
  );
  const stakingOrders = activeStakeOrders.filter(
    (order) => Number(order.stakeStatus) !== 1,
  );

  const loadActiveStakeOrders = useCallback(async () => {
    if (!account || !isBsc) {
      setActiveStakeOrders([]);
      setActiveStakeOrdersError('');
      return;
    }

    setActiveStakeOrdersLoading(true);
    setActiveStakeOrdersError('');

    try {
      const orders = await readStakeOrders(account, {
        requestPageNo: 1,
        requestPageSize: 100,
        stakeStatus: 0,
      });
      setActiveStakeOrders(orders);
    } catch (error) {
      setActiveStakeOrders([]);
      setActiveStakeOrdersError(getStakeErrorMessage(error));
    } finally {
      setActiveStakeOrdersLoading(false);
    }
  }, [account, isBsc]);

  const loadMemberInfo = useCallback(async () => {
    if (!account || !isBsc || !memberToken) {
      setMemberInfo(null);
      setMemberInfoError('');
      return null;
    }

    setMemberInfoLoading(true);
    setMemberInfoError('');

    try {
      const nextMemberInfo = normalizeMeInfoPayload(await meInfo());
      setMemberInfo(nextMemberInfo);
      return nextMemberInfo;
    } catch (error) {
      const errorMessage = error?.message || '用户信息读取失败，请稍后重试';
      setMemberInfo(null);
      setMemberInfoError(errorMessage);
      throw new Error(errorMessage, { cause: error });
    } finally {
      setMemberInfoLoading(false);
    }
  }, [account, isBsc, memberToken]);

  const loadDefaultStakeDays = useCallback(async () => {
    if (!account || !isBsc) {
      setDefaultStakeDays('');
      setDefaultStakeDaysError('');
      return '';
    }

    setDefaultStakeDaysLoading(true);
    setDefaultStakeDaysError('');

    try {
      const nextDefaultStakeDays = sanitizeStakeDaysInput(await readDefaultStakeDays());
      setDefaultStakeDays(nextDefaultStakeDays);
      return nextDefaultStakeDays;
    } catch (error) {
      const errorMessage = getStakeErrorMessage(error);
      setDefaultStakeDays('');
      setDefaultStakeDaysError(errorMessage);
      throw new Error(errorMessage, { cause: error });
    } finally {
      setDefaultStakeDaysLoading(false);
    }
  }, [account, isBsc]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadActiveStakeOrders();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadActiveStakeOrders]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowSeconds(Math.floor(Date.now() / 1000));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadMemberInfo().catch(() => { });
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadMemberInfo]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!account || !isBsc) {
        setDefaultStakeDays('');
        setDefaultStakeDaysLoading(false);
        setDefaultStakeDaysError('');
        return;
      }

      loadDefaultStakeDays().catch(() => { });
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [account, isBsc, loadDefaultStakeDays]);

  const handleInputValue = (event) => {
    setInputValue(sanitizeAmountInput(event.target.value));
    setSubmitError('');
  };

  const handleAssociateChange = (event) => {
    setAssociateInputState({
      account,
      value: event.target.value.replace(/\s+/g, ''),
    });
    setAssociateModalError('');
    setSubmitError('');
  };

  const handleFixedValue = (value) => {
    setInputValue(String(value));
    setSubmitError('');
  };

  const handleAllValue = () => {
    if (currentTokenBalance) {
      setInputValue(currentTokenBalance);
      setSubmitError('');
    }
  };

  const handleCoinChange = (nextCoin) => {
    setCoin(nextCoin);
    setInputValue('');
    setSubmitError('');
    setSubmitHash('');
    setSubmitStatus('');
  };

  const handleGoHistory = () => {
    navigate('/stake-history');
  };

  const getNormalizedAmount = () => {
    return sanitizeAmountInput(inputValue).replace(/\.$/, '');
  };

  const openAssociateModal = () => {
    setAssociateModalError('');
  };

  const closeAssociateModal = () => {
    setAssociateModalError('');
  };

  const executeStake = async (nextAssociateAddress = '', stakeDaysOverride = '') => {
    const normalizedAmount = sanitizeAmountInput(inputValue).replace(/\.$/, '');
    const normalizedStakeDays = sanitizeStakeDaysInput(stakeDaysOverride || defaultStakeDays);

    if (!normalizedAmount) {
      setSubmitError('请输入质押金额');
      return;
    }

    if (!normalizedStakeDays) {
      setSubmitError('默认质押时间读取失败，请稍后再试');
      return;
    }

    setSubmitLoading(true);
    setSubmitStatus('准备提交...');
    setSubmitError('');
    setSubmitHash('');

    try {
      const result = await submitStakeTransaction({
        stakeType: currentTokenSymbol,
        amountText: normalizedAmount,
        stakeDaysText: normalizedStakeDays,
        associateAddress: nextAssociateAddress,
        onProgress: setSubmitStatus,
      });

      setSubmitStatus('质押成功');
      setSubmitHash(result.hash);
      setInputValue('');
      writeStoredAssociateAddress(account, result.associateAddress || nextAssociateAddress);
      setAssociateInputState({
        account,
        value: result.associateAddress || nextAssociateAddress,
      });
      await refresh();
      await loadMemberInfo().catch(() => { });
      await loadActiveStakeOrders();
    } catch (error) {
      setSubmitError(getStakeErrorMessage(error));
      setSubmitStatus('');
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleAssociateModalConfirm = async () => {
    if (associateConfirmLoading || memberAuthLoading) {
      return;
    }

    const normalizedAssociateAddress = normalizeAssociatedValue(currentAssociateInput);
    const normalizedAssociateWalletAddress = normalizeAssociateAddress(normalizedAssociateAddress);

    if (!normalizedAssociateAddress) {
      setAssociateModalError('请输入正确的推荐码、推荐地址或顶点号');
      return;
    }

    if (
      account &&
      normalizedAssociateWalletAddress &&
      normalizedAssociateWalletAddress.toLowerCase() === account.toLowerCase()
    ) {
      setAssociateModalError('关联地址不能填写当前钱包地址');
      return;
    }

    setAssociateModalError('');
    setAssociateConfirmLoading(true);
    document.activeElement?.blur?.();

    try {
      if (memberNeedsAssociateAddress) {
        await authenticateMemberWithAssociateAddress(normalizedAssociateAddress);
      }

      setAssociateInputState({
        account,
        value: normalizedAssociateAddress,
      });
      writeStoredAssociateAddress(account, normalizedAssociateAddress);
      closeAssociateModal();
    } catch (error) {
      setAssociateModalError(getMemberAuthErrorMessage(error));
    } finally {
      setAssociateConfirmLoading(false);
    }
  };

  const handleStake = async () => {
    if (walletLoading || transactionLoading || stakeConfigLoading) {
      return;
    }

    if (!account || !isBsc) {
      await connect();
      return;
    }

    const normalizedAmount = getNormalizedAmount();

    if (!normalizedAmount) {
      setSubmitError('请输入质押金额');
      return;
    }

    if (memberNeedsAssociateAddress) {
      openAssociateModal();
      return;
    }

    setSubmitStatus('读取用户信息...');

    try {
      const latestMemberInfo = await loadMemberInfo();
      const latestMemberType = Number(latestMemberInfo?.memberType);

      const latestAssociatedAddress = normalizeAssociateAddress(latestMemberInfo?.associatedAddress);

      if (!latestAssociatedAddress) {
        setSubmitError('关联地址读取失败，请稍后再试');
        setSubmitStatus('');
        return;
      }

      if (latestAssociatedAddress.toLowerCase() === account.toLowerCase()) {
        setSubmitError('关联地址不能为当前钱包地址');
        setSubmitStatus('');
        return;
      }

      let finalStakeDays = '';

      if (latestMemberType === 0) {
        setSubmitStatus('读取默认质押时间...');
        finalStakeDays = sanitizeStakeDaysInput(await loadDefaultStakeDays());
      } else if (Number.isFinite(latestMemberType)) {
        finalStakeDays = SPECIAL_MEMBER_STAKE_DAYS;
      }

      if (!finalStakeDays) {
        setSubmitError(latestMemberType === 0 ? '默认质押时间读取失败，请稍后再试' : '用户类型读取失败，请稍后再试');
        setSubmitStatus('');
        return;
      }

      await executeStake(latestAssociatedAddress, finalStakeDays);
    } catch (error) {
      setSubmitError(getStakeErrorMessage(error));
      setSubmitStatus('');
    }
  };

  const handleRedeem = async (order) => {
    const orderNo = Number(order?.orderNo);

    if (!Number.isInteger(orderNo) || orderNo <= 0) {
      setSubmitError('质押订单编号无效');
      return;
    }

    if (!isStakeOrderRedeemable(order, nowSeconds)) {
      setSubmitError('质押未到期，暂不能赎回');
      return;
    }

    if (walletLoading || transactionLoading) {
      return;
    }

    if (!account || !isBsc) {
      await connect();
      return;
    }

    setRedeemLoadingOrderNo(String(orderNo));
    setSubmitStatus('准备赎回...');
    setSubmitError('');
    setSubmitHash('');

    try {
      const result = await submitRedeemTransaction({
        orderNo,
        onProgress: setSubmitStatus,
      });

      setSubmitStatus('赎回成功');
      setSubmitHash(result.hash);
      await refresh();
      await loadActiveStakeOrders();
    } catch (error) {
      setSubmitError(getStakeErrorMessage(error));
      setSubmitStatus('');
    } finally {
      setRedeemLoadingOrderNo('');
    }
  };

  return (
    <div className={Styles.page}>
      {walletError && <p className={Styles.wallet_error}>{walletError}</p>}
      <div className={Styles.daily_income}>
        <p className={Styles.income_text}>日化收益率</p>
        <p className={Styles.income_num}>0.10%</p>
      </div>
      <img className={Styles.income_img} src={DaylyIncomeImg} alt="" />
      <div className={Styles.stack_info}>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>锁仓周期</p>
          <p className={Styles.stake_data}>
            <span className={Styles.stake_data_child}>{displayedStakeDays}</span>天
          </p>
        </div>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>收益发放</p>
          <p className={Styles.stake_data}>
            <span className={Styles.stake_data_child}>TTS</span>(金本位)
          </p>
        </div>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>推荐奖励</p>
          <p className={Styles.stake_data}>
            <span className={Styles.stake_data_child}>3</span>%
          </p>
        </div>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>有效质押</p>
          <p className={Styles.stake_data}>
            <span className={Styles.stake_data_child}>100</span>
            {currentTokenSymbol}
          </p>
        </div>
      </div>
      <div className={Styles.coin_tabbar}>
        <div
          className={`${Styles.usdt_warp} ${coin ? Styles.active : ''}`}
          onClick={() => handleCoinChange(true)}
        >
          USDT 质押
        </div>
        <div
          className={`${Styles.tt_warp} ${coin ? '' : Styles.active}`}
          onClick={() => handleCoinChange(false)}
        >
          TTS 质押
        </div>
      </div>
      <div className={Styles.stake_mount_wrap}>
        <p className={Styles.unit}>{`质押金额(${currentTokenSymbol})`}</p>
        <p className={Styles.balance}>可用余额: {balanceText}</p>
      </div>
      <div className={Styles.input_wrap}>
        <input
          type="text"
          inputMode="decimal"
          className={Styles.input}
          placeholder="请输入质押金额"
          value={inputValue}
          onChange={handleInputValue}
        />
        <div className={Styles.coin}>
          <img className={Styles.coin_img} src={coin ? USDT : TTSIcon} alt="" />
          <span className={Styles.coin_name}>{currentTokenSymbol}</span>
        </div>
      </div>
      <div className={Styles.percent_wrap}>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(100)}>100 {currentTokenSymbol === 'USDT' ? 'U' : currentTokenSymbol}</div>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(500)}>500 {currentTokenSymbol === 'USDT' ? 'U' : currentTokenSymbol}</div>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(1000)}>1000 {currentTokenSymbol === 'USDT' ? 'U' : currentTokenSymbol}</div>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(5000)}>5000 {currentTokenSymbol === 'USDT' ? 'U' : currentTokenSymbol}</div>
        <div className={Styles.percent_child} onClick={handleAllValue}>全部</div>
      </div>
      {memberInfoError && <p className={Styles.submit_error}>{memberInfoError}</p>}
      {defaultStakeDaysError && <p className={Styles.submit_error}>{defaultStakeDaysError}</p>}
      {/* <p className={Styles.form_tip}>
        {hasBoundAssociateAddress
          ? `当前绑定地址: ${associateAddress}`
          : associateConfirmed && associateInputValue
            ? `待绑定地址: ${associateInputValue}，首次质押提交时将完成链上绑定`
          : hasInviteAssociateAddress
            ? '未绑定关联地址，已优先带入邀请链接地址，进入页面后会先要求确认'
            : '未绑定关联地址，进入页面后会先弹窗要求填写'}
      </p> */}
      <button
        type="button"
        className={Styles.go_stake}
        onClick={handleStake}
        disabled={walletLoading || transactionLoading || stakeConfigLoading}
      >
        {stakeButtonText}
      </button>
      {submitStatus && !transactionLoading && !submitError && (
        <p className={Styles.submit_success}>
          {submitStatus === '赎回成功' ? '赎回成功，请等待记录刷新。' : '质押成功，请等待余额刷新。'}
        </p>
      )}
      {transactionLoading && <p className={Styles.form_tip}>{submitStatus}</p>}
      {submitError && <p className={Styles.submit_error}>{submitError}</p>}
      {submitHash && (
        <a
          className={Styles.submit_link}
          href={`https://bscscan.com/tx/${submitHash}`}
          target="_blank"
          rel="noreferrer"
        >
          查看交易哈希
        </a>
      )}
      {associateModalVisible && (
        <div className={Styles.associate_modal_mask}>
          <div className={Styles.associate_modal}>
            <p className={Styles.associate_modal_title}>绑定推荐关系</p>
            <p className={Styles.associate_modal_desc}>
              {memberNeedsAssociateAddress
                ? '注册 DApp 前需要先绑定推荐关系，绑定成功后将无法修改。'
                : '首次质押前需要先绑定推荐关系，绑定成功后将无法修改。'}
            </p>
            <div className={Styles.associate_modal_input_wrap}>
              <input
                type="text"
                className={Styles.associate_modal_input}
                placeholder={hasInviteAssociateAddress ? '已从邀请链接带入，可修改' : '请输入推荐码或推荐地址'}
                value={currentAssociateInput}
                onChange={handleAssociateChange}
              />
            </div>
            {/* <p className={Styles.associate_modal_tip}>
              {hasInviteAssociateAddress
                ? '已优先带入邀请链接内容，你也可以修改后再提交。'
                : '如果没有推荐码或推荐地址，可以输入顶点号 888888。'}
            </p> */}
            {associateModalError && (
              <p className={Styles.associate_modal_error}>{associateModalError}</p>
            )}
            <div className={Styles.associate_modal_actions}>
              <button
                type="button"
                className={Styles.associate_modal_primary}
                onClick={handleAssociateModalConfirm}
                disabled={associateConfirmLoading || memberAuthLoading}
              >
                {associateConfirmLoading || memberAuthLoading ? '提交中...' : '确认绑定'}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className={Styles.rewards_rules_title}>
        <p className={Styles.mint_stake}>&nbsp;&nbsp;我的质押</p>
        <button
          type="button"
          className={Styles.history_record}
          onClick={handleGoHistory}
        >
          历史记录
        </button>
      </div>
      <div className={Styles.stake_history_list}>
        {activeStakeOrdersLoading && (
          <div className={Styles.history_empty}>质押记录加载中...</div>
        )}
        {!activeStakeOrdersLoading && activeStakeOrdersError && (
          <div className={Styles.history_empty}>{activeStakeOrdersError}</div>
        )}
        {!activeStakeOrdersLoading && !activeStakeOrdersError && stakingOrders.length === 0 && (
          <div className={Styles.history_empty}>暂无质押</div>
        )}
        {!activeStakeOrdersLoading && !activeStakeOrdersError && stakingOrders.map((order) => {
          const redeemable = isStakeOrderRedeemable(order, nowSeconds);

          return (
            <div className={Styles.new_history_wrap} key={order.orderNo}>
              <div className={Styles.history_content}>
                <div className={Styles.left}>
                  <div className={Styles.stake_amout}>
                    <p>质押金额</p>
                    <p>{(order.stakeAmount)} {order.tokenSymbol}</p>
                  </div>
                  <div className={Styles.dead_time}>
                    <p>剩余时间</p>
                    <p>{formatStakeCountdown(order.availableRedeemTime, nowSeconds)}</p>
                  </div>
                </div>
                <div className={Styles.right}>
                  <div className={Styles.stake_amout}>
                    <p>LP 数量</p>
                    <p>{order.liquidityTokenAmount}</p>
                  </div>
                  <div className={Styles.dead_time}>
                    <p>状态</p>
                    <p className={Styles.lock}>{order.statusText}</p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={Styles.income_detail}
                onClick={() => handleRedeem(order)}
                disabled={!redeemable || redeemLoadingOrderNo === String(order.orderNo)}
              >
                到期赎回
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default Index;
