import { useState } from "react";
import Styles from "./index.module.scss";
import DaylyIncomeImg from '../../assets/image/daily_income_img.png';
import USDT from '../../assets/image/usdt.png';
import TT from '../../assets/image/tt.png';
import { useWallet } from "../../hooks/useWallet.js";

const Index = () => {

  const [coin, setCoin] = useState(true);
  const [inputValue, setInputValue] = useState('');
  const {
    account,
    shortAccount,
    isBsc,
    usdtBalance,
    loading: walletLoading,
    error: walletError,
    connect,
    refresh,
  } = useWallet();

  const balanceText = coin
    ? account
      ? isBsc
        ? walletLoading
          ? '查询中...'
          : `${usdtBalance || '0'} USDT`
        : '请切换到 BSC'
      : '请先连接钱包'
    : '0 TT';

  const walletButtonText = account
    ? isBsc
      ? walletLoading
        ? '刷新中'
        : '刷新'
      : '切换BSC'
    : '连接钱包';

  const handleInputValue = (e) => setInputValue(e.target.value);

  const handleFixedValue = (value) => {
    if (value === '') return;
    setInputValue(value);
  }

  const handleAllValue = () => {
    if (coin && usdtBalance) {
      setInputValue(usdtBalance);
    }
  }

  const handleWalletAction = () => {
    if (account && isBsc) {
      refresh();
      return;
    }

    connect();
  }


  return (
    <div className={Styles.page}>
      <div className={Styles.wallet_bar}>
        <div className={Styles.wallet_info}>
          <span>钱包地址</span>
          <strong>{shortAccount || '未连接'}</strong>
        </div>
        <button
          type="button"
          className={Styles.wallet_button}
          onClick={handleWalletAction}
          disabled={walletLoading}
        >
          {walletButtonText}
        </button>
      </div>
      {walletError && <p className={Styles.wallet_error}>{walletError}</p>}
      <div className={Styles.daily_income}>
        <p className={Styles.income_text}>日化收益率</p>
        <p className={Styles.income_num}>0.10%</p>
      </div>
      <img className={Styles.income_img} src={DaylyIncomeImg}></img>
      <div className={Styles.stack_info}>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>锁仓周期</p>
          <p className={Styles.stake_data}><span className={Styles.stake_data_child}>30</span>天</p>
        </div>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>收益发放</p>
          <p className={Styles.stake_data}><span className={Styles.stake_data_child}>TT</span>(金本位)</p>
        </div>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>推荐奖励</p>
          <p className={Styles.stake_data}><span className={Styles.stake_data_child}>3</span>%</p>
        </div>
        <div className={Styles.stake_child}>
          <p className={Styles.stake_text}>最小质押</p>
          <p className={Styles.stake_data}><span className={Styles.stake_data_child}>100</span>USDT</p>
        </div>
      </div>
      <div className={Styles.coin_tabbar}>
        <div className={`${Styles.usdt_warp}  ${coin ? Styles.active : ''}`} onClick={() => setCoin(true)}>USDT 质押</div>
        <div className={`${Styles.tt_warp} ${coin ? '' : Styles.active}`} onClick={() => setCoin(false)}>TT 质押</div>
      </div>
      <div className={Styles.stake_mount_wrap}>
        <p className={Styles.unit}>{`质押金额${coin ? '(USDT)' : '(TT)'}`}</p>
        <p className={Styles.balance}>可用余额: {balanceText}</p>
      </div>
      <div className={Styles.input_wrap}>
        <input type="number" className={Styles.input} placeholder="请输入质押金额" value={inputValue} onChange={handleInputValue} />
        <div className={Styles.coin}>
          <img className={Styles.coin_img} src={`${coin ? USDT : TT}`} alt="" />
          <span className={Styles.coin_name}>{`${coin ? 'USDT' : 'TT'}`}</span>
        </div>
      </div>
      <div className={Styles.percent_wrap}>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(100)}>100</div>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(500)}>500</div>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(1000)}>1000</div>
        <div className={Styles.percent_child} onClick={() => handleFixedValue(5000)}>5000</div>
        <div className={Styles.percent_child} onClick={handleAllValue}>全部</div>
      </div>
      <div className={Styles.go_stake}>去质押</div>
      <div className={Styles.rewards_rules_title}>
        <p className={Styles.mint_stake}>&nbsp;&nbsp;我的质押</p>
        <p className={Styles.history_record}>历史记录</p>
      </div>
      <div className={Styles.new_history_wrap}>
        <div className={Styles.left}>
          <div className={Styles.stake_amout}>
            <p>质押金额</p>
            <p>1000 usdt</p>
          </div>
          <div className={Styles.dead_time}>
            <p>剩余时间</p>
            <p>20:12:43</p>
          </div>
          <div className={Styles.income_detail}>收益明细</div>
        </div>
        <div className={Styles.right}>
          <div className={Styles.stake_amout}>
            <p>累计金额</p>
            <p>30.00 TT</p>
          </div>
          <div className={Styles.dead_time}>
            <p>状态</p>
            <p className={Styles.lock}>锁仓中</p>
          </div>
          <div className={Styles.income_detail}>提前赎回</div>
        </div>
      </div>
    </div>
  )
}

export default Index;
