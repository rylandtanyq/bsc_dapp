import { useCallback, useEffect, useState } from 'react';
import { toSvg } from 'jdenticon/browser';
import Styles from './index.module.scss';
import RewardsImg from '../../assets/image/rewards.png';
import RewardsGiftImg from '../../assets/image/rewards_gift.png';
import { InformationCircleFill } from 'antd-mobile-icons';
import {
  formatAssociatedRewardRatio,
  readAssociatedRewardRatio,
} from '../../utils/stakehub.js';
import { getEthereumProvider } from '../../utils/wallet.js';
import {
  getInviteSummary,
  meInfo,
  queryPageInviteStakeOrder,
} from '../../utils/axios_url.js';
import { useWallet } from '../../hooks/useWallet.js';
import copy from 'copy-to-clipboard';

const DEFAULT_PAGE_SIZE = 10;
const DEFAULT_INVITE_SUMMARY = {
  inviteAmount: 0,
  validInviteAmount: 0,
  accumulatedRewardAmount: 0,
  yesterdayRewardAmount: 0,
};
const DEFAULT_INVITE_CODE = {
  directlyChildrenAmount: 0,
  inviteCode: '',
  code: '',
};

function pickFirstNumber(...values) {
  for (const value of values) {
    const numericValue = Number(value);
    if (Number.isFinite(numericValue)) {
      return numericValue;
    }
  }

  return 0;
}

function pickFirstString(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value);
    }
  }

  return '';
}

let copyToastTimer = null;

function showCopyToast(content) {
  if (typeof document === 'undefined') {
    return;
  }

  let toastElement = document.getElementById('mine-copy-toast');

  if (!toastElement) {
    toastElement = document.createElement('div');
    toastElement.id = 'mine-copy-toast';
    document.body.appendChild(toastElement);
  }

  toastElement.textContent = content;
  Object.assign(toastElement.style, {
    position: 'fixed',
    left: '50%',
    top: '45%',
    transform: 'translate(-50%, -50%)',
    zIndex: '99999',
    maxWidth: '80vw',
    padding: '10px 16px',
    borderRadius: '8px',
    background: 'rgba(0, 0, 0, 0.78)',
    color: '#fff',
    fontSize: '14px',
    lineHeight: '20px',
    textAlign: 'center',
    pointerEvents: 'none',
    opacity: '1',
    transition: 'opacity 0.2s ease',
  });

  if (copyToastTimer) {
    window.clearTimeout(copyToastTimer);
  }

  copyToastTimer = window.setTimeout(() => {
    toastElement.style.opacity = '0';
  }, 2000);
}

const copyAddressFn = async (value) => {
  const copyText = String(value || '').trim();

  if (!copyText) {
    showCopyToast('复制失败');
    return;
  }

  let copied = false;

  try {
    copied = copy(copyText);
  } catch (error) {
    console.log(error, 'copy-to-clipboard failed');
  }

  try {
    if (!copied && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(copyText);
      copied = true;
    }
  } catch (error) {
    console.log(error, 'clipboard writeText failed');
  }

  showCopyToast(copied ? '复制成功' : '复制失败');
};

function normalizeInviteOrderItem(item, index) {
  const stakeAddress = pickFirstString(
    item?.stakeAddress,
    item?.address,
    item?.inviteAddress,
    item?.userAddress,
    item?.walletAddress,
  );
  const stakeAmount = pickFirstString(
    item?.stakeAmount,
    item?.rechargeAmount,
    item?.amount,
    item?.orderAmount,
  );
  const associatedRewardTokenAmount = pickFirstString(
    item?.associatedRewardTokenAmount,
    item?.rewardAmount,
    item?.refundAmount,
    item?.returnAmount,
    item?.inviteRewardAmount,
  );
  const id = pickFirstString(
    item?.stakeOrderId,
    item?.id,
    item?.orderNo,
    `${stakeAddress}-${index}`,
  );

  return {
    id,
    address: stakeAddress,
    stakeAddress,
    stakeAmount,
    associatedRewardTokenAmount,
  };
}

function normalizeInviteOrderPage(payload, fallbackPageNo, fallbackPageSize) {
  const result = payload?.result ?? payload ?? {};
  const pageContainer = [result?.page, result?.data, result].find(
    (value) => value && typeof value === 'object',
  ) || {};
  const rawList = [
    pageContainer?.records,
    pageContainer?.list,
    pageContainer?.rows,
    pageContainer?.items,
    pageContainer?.data,
    pageContainer?.array,
    result?.records,
    result?.list,
    result?.rows,
    result?.items,
    result?.array,
  ].find(Array.isArray) || [];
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
      Math.ceil(total / Math.max(pageSize, 1)),
    ),
  );

  return {
    list: rawList.map((item, index) => normalizeInviteOrderItem(item, index)),
    total,
    pageNo,
    pageSize,
    totalPages,
  };
}

function getWalletAvatar(value, size = 60) {
  const seed = value || 'tt-wallet';
  return `data:image/svg+xml;utf8,${encodeURIComponent(toSvg(seed, size))}`;
}

function Index() {
  const {
    account,
    isBsc,
    providerReady,
    memberAuth,
    loading: walletLoading,
  } = useWallet();
  const memberToken = memberAuth?.token || '';
  const [associatedRewardRatioText, setAssociatedRewardRatioText] = useState('--');
  const [inviteSummaryData, setInviteSummaryData] = useState(DEFAULT_INVITE_SUMMARY);
  const [inviteOrderList, setInviteOrderList] = useState([]);
  const [inviteOrderLoading, setInviteOrderLoading] = useState(false);
  const [inviteOrderError, setInviteOrderError] = useState('');
  const [requestPageNo, setRequestPageNo] = useState(1);
  const [requestPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [inviteOrderTotal, setInviteOrderTotal] = useState(0);
  const [inviteOrderTotalPages, setInviteOrderTotalPages] = useState(1);
  const [inviteCode, setInviteCode] = useState(DEFAULT_INVITE_CODE);
  const displayedInviteSummaryData = account ? inviteSummaryData : DEFAULT_INVITE_SUMMARY;
  const displayedInviteOrderList = account ? inviteOrderList : [];
  const displayedInviteOrderTotal = account ? inviteOrderTotal : 0;
  const displayedInviteOrderTotalPages = account ? inviteOrderTotalPages : 1;
  const displayedInviteOrderError = account ? inviteOrderError : '';
  const displayedInviteCode = account && memberToken && inviteCode && typeof inviteCode === 'object'
    ? inviteCode
    : DEFAULT_INVITE_CODE;
  const walletAvatar = getWalletAvatar(account);
  const inviteCodeValue = pickFirstString(displayedInviteCode?.inviteCode, displayedInviteCode?.code);
  const inviteLink = inviteCodeValue
    ? `https://tts-lp.com/?code=${encodeURIComponent(inviteCodeValue)}`
    : '';

  function formatAddress(value, start = 4, end = 4) {
    if (!value) return ''
    if (value.length <= start + end) return value
    return `${value.slice(0, start)}...${value.slice(-end)}`
  }

  const loadAssociatedRewardRatio = useCallback(async () => {
    const provider = getEthereumProvider();
    if (!provider || !isBsc) {
      setAssociatedRewardRatioText('--');
      return;
    }

    try {
      const ratio = await readAssociatedRewardRatio(provider);
      setAssociatedRewardRatioText(formatAssociatedRewardRatio(ratio));
    } catch (error) {
      console.log(error, 'associatedRewardRatio 执行错误');
      setAssociatedRewardRatioText('--');
    }
  }, [isBsc]);

  useEffect(() => {
    if (!providerReady || walletLoading) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      void loadAssociatedRewardRatio();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [account, isBsc, providerReady, walletLoading, loadAssociatedRewardRatio]);

  useEffect(() => {
    const provider = getEthereumProvider();

    if (!provider?.on) {
      return () => {
      };
    }

    const handleChainChange = () => {
      void loadAssociatedRewardRatio();
    };

    const handleAccountsChange = () => {
      void loadAssociatedRewardRatio();
    };

    provider.on('chainChanged', handleChainChange);
    provider.on('accountsChanged', handleAccountsChange);

    return () => {
      provider.removeListener?.('chainChanged', handleChainChange);
      provider.removeListener?.('accountsChanged', handleAccountsChange);
    };
  }, [loadAssociatedRewardRatio]);

  useEffect(() => {
    if (!account || !memberToken) {
      return;
    }

    getInviteSummary(account).then((payload) => {
      const result = payload?.result;
      setInviteSummaryData(result || DEFAULT_INVITE_SUMMARY);
    }).catch((error) => {
      console.log(error, 'getInviteSummary 执行错误');
      setInviteSummaryData(DEFAULT_INVITE_SUMMARY);
    })
  }, [account, memberToken])

  useEffect(() => {
    if (!account || !memberToken) {
      return;
    }

    let isActive = true;

    const loadInviteOrders = async () => {
      setInviteOrderLoading(true);
      setInviteOrderError('');

      try {
        const payload = await queryPageInviteStakeOrder(
          {
            requestPageNo,
            requestPageSize,
          },
          {
            address: account,
            stakeType: '',
          },
        );
        if (!isActive) {
          return;
        }

        const pageData = normalizeInviteOrderPage(payload, requestPageNo, requestPageSize);
        setInviteOrderList(pageData.list);
        setInviteOrderTotal(pageData.total);
        setInviteOrderTotalPages(pageData.totalPages);
      } catch (error) {
        if (!isActive) {
          return;
        }

        console.log(error, 'queryPageInviteStakeOrder 执行错误');
        setInviteOrderList([]);
        setInviteOrderTotal(0);
        setInviteOrderTotalPages(1);
        setInviteOrderError('邀请列表加载失败，请稍后重试');
      } finally {
        if (isActive) {
          setInviteOrderLoading(false);
        }
      }
    };

    void loadInviteOrders();

    return () => {
      isActive = false;
    };
  }, [account, memberToken, requestPageNo, requestPageSize]);

  useEffect(() => {
    if (!memberToken) {
      return;
    }

    meInfo().then((payload) => {
      const result = payload?.result;
      setInviteCode(result && typeof result === 'object' ? result : DEFAULT_INVITE_CODE);
    }).catch(() => {
      setInviteCode(DEFAULT_INVITE_CODE);
    })
  }, [memberToken])

  const handlePrevPage = () => {
    setRequestPageNo((currentPageNo) => Math.max(1, currentPageNo - 1));
  };

  const handleNextPage = () => {
    setRequestPageNo((currentPageNo) => Math.min(displayedInviteOrderTotalPages, currentPageNo + 1));
  };

  return (
    <div className={Styles.page}>
      <div className={Styles.user_wrap}>
        <div className={Styles.avatar}>
          <img className={Styles.avatar_img} src={walletAvatar} alt="钱包头像" />
        </div>
        <div className={Styles.user_info}>
          <p className={Styles.my_invate_code}>我的地址</p>
          <div className={Styles.invite_code}>
            <span className={Styles.code}>{formatAddress(account)}</span>
            <div className={Styles.copy_button} onClick={() => copyAddressFn(account)}>
              <i className="iconfont icon-fuzhi"></i>
              <span className={Styles.copy_button_text}>复制</span>
            </div>
          </div>
        </div>
      </div>
      <div className={Styles.invited_rewards}>
        <div className={Styles.invited_left}>
          <p className={Styles.title}>邀请奖励</p>
          <p className={Styles.link} onClick={() => copyAddressFn(inviteLink)}>{inviteLink}</p>
          <div className={Styles.copy_button} onClick={() => copyAddressFn(inviteLink)}>
            <i className="iconfont icon-fuzhi"></i>
            <span className={Styles.copy_button_text}>复制</span>
          </div>
        </div>
        <div className={Styles.invited_right}>
          <img src={RewardsImg} className={Styles.rewards_img} alt="" />
        </div>
      </div>
      <div className={Styles.rewards_rules_title}>邀请奖励规则</div>
      <div className={Styles.rewards_rules}>
        <div className={Styles.rules_left}>
          <p className={Styles.level1rewards}>一级推荐奖励</p>
          <p className={Styles.threepercent}>{associatedRewardRatioText}</p>
          <p className={Styles.rule_desc}><InformationCircleFill />&nbsp;好友质押收益的{associatedRewardRatioText}作为奖励</p>
        </div>
        <div className={Styles.rules_right}>
          <img src={RewardsGiftImg} className={Styles.rewards_gift} alt="" />
        </div>
      </div>
      <div className={Styles.rewards_rules_title}>邀请数据</div>
      <div className={Styles.invide_data}>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>邀请人数</div>
          <div className={Styles.data}><span className={Styles.num}>{displayedInviteCode.directlyChildrenAmount || 0}</span>人</div>
        </div>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>有效质押人数</div>
          <div className={Styles.data}><span className={Styles.num}>{displayedInviteSummaryData.validInviteAmount}</span>人</div>
        </div>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>累计获得奖励</div>
          <div className={`${Styles.data} ${Styles.data_green}`}><span className={Styles.num}>{displayedInviteSummaryData.accumulatedRewardAmount}</span>TTS</div>
        </div>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>昨日获得奖励</div>
          <div className={`${Styles.data} ${Styles.data_green}`}><span className={Styles.num}>{displayedInviteSummaryData.yesterdayRewardAmount}</span>TTS</div>
        </div>
      </div>
      <div className={Styles.rewards_rules_title}>我的邀请收益</div>
      <div className={Styles.invide_list}>
        <div className={Styles.list_toolbar}>
          <div className={Styles.page_text}>{`第 ${requestPageNo}/${displayedInviteOrderTotalPages} 页 · 共 ${displayedInviteOrderTotal} 条`}</div>
        </div>
        <div className={Styles.list_title}>
          <div className={Styles.address}>地址</div>
          <div className={Styles.recharge_amount}>充值金额</div>
          <div className={Styles.refund_amount}>返还金额(TTS)</div>
        </div>
        {!account && (
          <div className={Styles.list_empty}>连接钱包后查看邀请列表</div>
        )}
        {account && inviteOrderLoading && (
          <div className={Styles.list_empty}>邀请列表加载中...</div>
        )}
        {account && !inviteOrderLoading && displayedInviteOrderError && (
          <div className={Styles.list_empty}>{displayedInviteOrderError}</div>
        )}
        {account && !inviteOrderLoading && !displayedInviteOrderError && displayedInviteOrderList.length === 0 && (
          <div className={Styles.list_empty}>暂无邀请订单</div>
        )}
        {displayedInviteOrderList.map((item) => (
          <div className={Styles.list_tile} key={item.id}>
            <div className={Styles.address}>{formatAddress(item.stakeAddress || '--')}</div>
            <div className={Styles.recharge_amount}>{item.stakeAmount || '--'}</div>
            <div className={Styles.refund_amount}>{item.associatedRewardTokenAmount || '--'}</div>
          </div>
        ))}
        <div className={Styles.list_pager}>
          <button
            type="button"
            className={Styles.pager_button}
            onClick={handlePrevPage}
            disabled={inviteOrderLoading || requestPageNo <= 1}
          >
            上一页
          </button>
          <button
            type="button"
            className={Styles.pager_button}
            onClick={handleNextPage}
            disabled={inviteOrderLoading || requestPageNo >= displayedInviteOrderTotalPages}
          >
            下一页
          </button>
        </div>
      </div>
    </div>
  )
}

export default Index;
