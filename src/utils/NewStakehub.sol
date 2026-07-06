// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import "@openzeppelin/contracts/access/Ownable.sol";
import "./IERC20.sol";
import "./IPancakeFactory.sol";
import "./IPancakePair.sol";
import "./IPancakeRouter01.sol";

contract TTStakeHub is Ownable {
    uint256 private constant RATIO_DENOMINATOR = 1000;

    IPancakeRouter01 public PANCAKE_ROUTER;
    IERC20 public USDT_TOKEN;
    IERC20 public TT_TOKEN;

    uint256 public minimumStakeForTTAmount;
    uint256 public maximumStakeForTTAmount;
    uint256 public minimumStakeForUSDTAmount;
    uint256 public maximumStakeForUSDTAmount;
    uint256 public stakeForUSDTPreFeeRatio = 15;
    uint256 public stakeForTTPreFeeRatio = 15;
    uint8 public stakeDays;
    uint256 public dailyInterestRate;
    uint32 public nextOrderNo = 1;
    address public feeReceiverAddress = address(0);

    mapping(address => address) public associateAddressTable;
    mapping(uint32 => StakeOrder) public stakeOrderTable;
    mapping(address => uint32[]) private userOrderNos;
    bool private entered;

    modifier nonReentrant() {
        require(!entered, "Reentrant call");
        entered = true;
        _;
        entered = false;
    }

    struct StakeOrder {
        uint32 orderNo;
        address stakeAddress;
        uint8 stakeType;
        uint256 stakeAmount;
        uint256 stakeValue;
        uint8 stakeDays;
        uint256 liquuidityTokenAmount;
        uint256 preFeeAmount;
        uint256 dailyInterestRate;
        uint8 redeemStatus;
        uint256 stakeTime;
        uint256 availableRedeemTime;
    }

    struct StakeResult {
        uint256 preFeeAmount;
        uint256 tradeTTAmount;
        uint256 tradeUSDTAmount;
        uint256 addedTTAmount;
        uint256 addedUSDTAmount;
        uint256 liquidityTokenAmount;
    }

    struct ContractAddressConfig {
        address routerAddress;
        address usdtTokenAddress;
        address ttTokenAddress;
        address feeReceiverAddress;
    }

    struct StakeAmountConfig {
        uint256 minimumUSDTAmount;
        uint256 maximumUSDTAmount;
        uint256 minimumTTAmount;
        uint256 maximumTTAmount;
    }

    struct StakeFeeConfig {
        uint256 usdtPreFeeRatio;
        uint256 ttPreFeeRatio;
    }

    struct StakeTimeConfig {
        uint8 stakeDays;
        uint256 dailyInterestRate;
    }

    event StakedEvent(
        uint32 indexed orderNo,
        address indexed stakeAddress,
        uint8 indexed stakeType,
        uint256 stakeAmount,
        uint8 stakeDays,
        address associatedAddress,
        uint256 preFeeAmount,
        uint256 tradeTTAmount,
        uint256 tradeUSDTAmount,
        uint256 addedTTAmount,
        uint256 addedUSDTAmount,
        uint256 liquidityTokenAmount,
        uint256 stakeTime,
        uint256 availableRedeemTime
    );

    event RedeemedEvent(
        uint32 indexed orderNo,
        address indexed stakeAddress,
        uint256 interestValue,
        uint256 interestTokenAmount,
        uint256 redeemUSDTAmount,
        uint256 redeemTTAmount,
        uint256 redeemTime
    );

    constructor(
        address initialOwner,
        ContractAddressConfig memory addressConfig,
        StakeAmountConfig memory amountConfig,
        StakeFeeConfig memory feeConfig,
        StakeTimeConfig memory timeConfig
    ) Ownable(initialOwner) {
        _setRouterAndTokens(addressConfig.routerAddress, addressConfig.usdtTokenAddress, addressConfig.ttTokenAddress);
        _setFeeReceiverAddress(addressConfig.feeReceiverAddress);
        _setStakeAmountRanges(
            amountConfig.minimumUSDTAmount,
            amountConfig.maximumUSDTAmount,
            amountConfig.minimumTTAmount,
            amountConfig.maximumTTAmount
        );
        _setPreFeeRatios(feeConfig.usdtPreFeeRatio, feeConfig.ttPreFeeRatio);
        _setStakeConfig(timeConfig.stakeDays, timeConfig.dailyInterestRate);
    }

    function setRouterAndTokens(address routerAddress, address usdtTokenAddress, address ttTokenAddress) public onlyOwner {
        _setRouterAndTokens(routerAddress, usdtTokenAddress, ttTokenAddress);
    }

    function setFeeReceiverAddress(address newFeeReceiverAddress) public onlyOwner {
        _setFeeReceiverAddress(newFeeReceiverAddress);
    }

    function setStakeAmountRanges(
        uint256 minimumUSDTAmount,
        uint256 maximumUSDTAmount,
        uint256 minimumTTAmount,
        uint256 maximumTTAmount
    ) public onlyOwner {
        _setStakeAmountRanges(minimumUSDTAmount, maximumUSDTAmount, minimumTTAmount, maximumTTAmount);
    }

    function setPreFeeRatios(uint256 usdtPreFeeRatio, uint256 ttPreFeeRatio) public onlyOwner {
        _setPreFeeRatios(usdtPreFeeRatio, ttPreFeeRatio);
    }

    function setStakeConfig(uint8 newStakeDays, uint256 newDailyInterestRate) public onlyOwner {
        _setStakeConfig(newStakeDays, newDailyInterestRate);
    }

    receive() external payable {}

    function withdrawToken(address tokenAddress, address to, uint256 amount) public onlyOwner {
        require(tokenAddress != address(0), "Invalid token address");
        require(to != address(0), "Invalid receiver");
        require(IERC20(tokenAddress).transfer(to, amount), "Withdraw token failure");
    }

    function withdrawNative(address payable to, uint256 amount) public onlyOwner {
        require(to != address(0), "Invalid receiver");
        require(address(this).balance >= amount, "Insufficient native balance");
        (bool success,) = to.call{value: amount}("");
        require(success, "Withdraw native failure");
    }

    function _setRouterAndTokens(address routerAddress, address usdtTokenAddress, address ttTokenAddress) internal {
        require(routerAddress != address(0), "Invalid router address");
        require(usdtTokenAddress != address(0), "Invalid USDT address");
        require(ttTokenAddress != address(0), "Invalid TT address");
        PANCAKE_ROUTER = IPancakeRouter01(routerAddress);
        USDT_TOKEN = IERC20(usdtTokenAddress);
        TT_TOKEN = IERC20(ttTokenAddress);
    }

    function _setFeeReceiverAddress(address newFeeReceiverAddress) internal {
        require(newFeeReceiverAddress != address(0), "Invalid fee receiver");
        feeReceiverAddress = newFeeReceiverAddress;
    }

    function _setStakeAmountRanges(
        uint256 minimumUSDTAmount,
        uint256 maximumUSDTAmount,
        uint256 minimumTTAmount,
        uint256 maximumTTAmount
    ) internal {
        require(maximumUSDTAmount >= minimumUSDTAmount, "Invalid USDT amount range");
        require(maximumTTAmount >= minimumTTAmount, "Invalid TT amount range");
        minimumStakeForUSDTAmount = minimumUSDTAmount;
        maximumStakeForUSDTAmount = maximumUSDTAmount;
        minimumStakeForTTAmount = minimumTTAmount;
        maximumStakeForTTAmount = maximumTTAmount;
    }

    function _setPreFeeRatios(uint256 usdtPreFeeRatio, uint256 ttPreFeeRatio) internal {
        require(usdtPreFeeRatio < RATIO_DENOMINATOR, "Invalid USDT fee ratio");
        require(ttPreFeeRatio < RATIO_DENOMINATOR, "Invalid TT fee ratio");
        stakeForUSDTPreFeeRatio = usdtPreFeeRatio;
        stakeForTTPreFeeRatio = ttPreFeeRatio;
    }

    function _setStakeConfig(uint8 newStakeDays, uint256 newDailyInterestRate) internal {
        require(newStakeDays > 0, "Invalid stake days");
        require(newDailyInterestRate <= RATIO_DENOMINATOR, "Invalid daily interest rate");
        stakeDays = newStakeDays;
        dailyInterestRate = newDailyInterestRate;
    }

    function _createStakeOrder(
        address stakeAddress,
        uint8 stakeType,
        uint256 stakeAmount,
        uint256 stakeValue,
        uint256 liquidityTokenAmount,
        uint256 preFeeAmount
    ) internal returns (uint32 orderNo) {
        orderNo = nextOrderNo;
        nextOrderNo = orderNo + 1;
        uint256 stakeTime = block.timestamp;
        uint256 availableRedeemTime = stakeTime + uint256(stakeDays) * 1 days;
        stakeOrderTable[orderNo] = StakeOrder({
            orderNo: orderNo,
            stakeAddress: stakeAddress,
            stakeType: stakeType,
            stakeAmount: stakeAmount,
            stakeValue: stakeValue,
            stakeDays: stakeDays,
            liquuidityTokenAmount: liquidityTokenAmount,
            preFeeAmount: preFeeAmount,
            dailyInterestRate: dailyInterestRate,
            redeemStatus: 0,
            stakeTime: stakeTime,
            availableRedeemTime: availableRedeemTime
        });
        userOrderNos[stakeAddress].push(orderNo);
    }


    function _emitStakeEvent(
        uint32 orderNo,
        address associatedAddress,
        StakeResult memory result
    ) internal {
        StakeOrder memory order = stakeOrderTable[orderNo];
        emit StakedEvent(
            order.orderNo,
            order.stakeAddress,
            order.stakeType,
            order.stakeAmount,
            order.stakeDays,
            associatedAddress,
            order.preFeeAmount,
            result.tradeTTAmount,
            result.tradeUSDTAmount,
            result.addedTTAmount,
            result.addedUSDTAmount,
            order.liquuidityTokenAmount,
            order.stakeTime,
            order.availableRedeemTime
        );
    }

    function stakeForUSDT(
        uint256 stakeAmount,
        address associateAddress,
        uint256 tadeSlippage,
        uint256 addliquidityTTSlippage,
        uint256 addliquidityUSDTSlippage
    ) public nonReentrant {
        address associatedAddress = _bindAssociateAddress(msg.sender, associateAddress);
        _validateStakeParams(stakeAmount, tadeSlippage, addliquidityTTSlippage, addliquidityUSDTSlippage, true);

        bool transferFromResult = USDT_TOKEN.transferFrom(msg.sender, address(this), stakeAmount);
        require(transferFromResult, "Transfer failure");

        StakeResult memory result = _executeStakeForUSDT(
            stakeAmount,
            tadeSlippage,
            addliquidityTTSlippage,
            addliquidityUSDTSlippage
        );

        uint32 orderNo = _createStakeOrder(msg.sender, 0, stakeAmount, stakeAmount, result.liquidityTokenAmount, result.preFeeAmount);
        _emitStakeEvent(orderNo, associatedAddress, result);
    }
    function stakeForTT(
        uint256 stakeAmount,
        address associateAddress,
        uint256 tadeSlippage,
        uint256 addliquidityTTSlippage,
        uint256 addliquidityUSDTSlippage
    ) public nonReentrant  {
        address associatedAddress = _bindAssociateAddress(msg.sender, associateAddress);
        _validateStakeParams(stakeAmount, tadeSlippage, addliquidityTTSlippage, addliquidityUSDTSlippage, false);

        bool transferFromResult = TT_TOKEN.transferFrom(msg.sender, address(this), stakeAmount);
        require(transferFromResult, "Transfer failure");

        StakeResult memory result = _executeStakeForTT(
            stakeAmount,
            tadeSlippage,
            addliquidityTTSlippage,
            addliquidityUSDTSlippage
        );
        uint256 stakeValue = _quoteFinalAmount(stakeAmount, _TTtoUSDTPath());
        require(stakeValue > 0, "Invalid stake value");
        uint32 orderNo = _createStakeOrder(msg.sender, 1, stakeAmount, stakeValue, result.liquidityTokenAmount, result.preFeeAmount);
        _emitStakeEvent(orderNo, associatedAddress, result);
    }

    function redeem(
        uint32 orderNo,
        uint256 rewardTradeSlippage,
        uint256 removeLiquidityTTSlippage,
        uint256 removeLiquidityUSDTSlippage
    ) public nonReentrant {
        _validateSlippage(rewardTradeSlippage);
        _validateSlippage(removeLiquidityTTSlippage);
        _validateSlippage(removeLiquidityUSDTSlippage);

        StakeOrder memory order = stakeOrderTable[orderNo];
        require(order.orderNo == orderNo && orderNo != 0, "Invalid order");
        require(order.stakeAddress == msg.sender, "Invalid order owner");
        require(order.redeemStatus == 0, "Order redeemed");
        require(block.timestamp >= order.availableRedeemTime, "Order is not redeemable");

        uint256 interestValue = order.stakeValue * order.stakeDays * order.dailyInterestRate / RATIO_DENOMINATOR;
        uint256 interestTokenAmount;
        if (interestValue > 0) {
            require(USDT_TOKEN.balanceOf(address(this)) >= interestValue, "Insufficient reward USDT");
            interestTokenAmount = _swapUSDTtoTT(interestValue, rewardTradeSlippage, _USDTtoTTPath());
        }

        (uint256 redeemUSDTAmount, uint256 redeemTTAmount) = _removeUSDTAndTTLiquidity(
            order.liquuidityTokenAmount,
            removeLiquidityUSDTSlippage,
            removeLiquidityTTSlippage
        );

        stakeOrderTable[orderNo].redeemStatus = 1;

        require(USDT_TOKEN.transfer(msg.sender, redeemUSDTAmount), "Redeem USDT transfer failure");
        require(TT_TOKEN.transfer(msg.sender, redeemTTAmount), "Redeem TT transfer failure");
        if (interestTokenAmount > 0) {
            require(TT_TOKEN.transfer(msg.sender, interestTokenAmount), "Reward transfer failure");
        }

        emit RedeemedEvent(
            orderNo,
            msg.sender,
            interestValue,
            interestTokenAmount,
            redeemUSDTAmount,
            redeemTTAmount,
            block.timestamp
        );
    }

    function markOrderRedeemed(uint32 orderNo) public onlyOwner {
        StakeOrder storage order = stakeOrderTable[orderNo];
        require(order.orderNo == orderNo && orderNo != 0, "Invalid order");
        require(order.redeemStatus == 0, "Order redeemed");
        order.redeemStatus = 1;
    }

    function getMyStakeOrders() public view returns (StakeOrder[] memory orders) {
        uint32[] storage orderNos = userOrderNos[msg.sender];
        orders = new StakeOrder[](orderNos.length);
        for (uint256 index = 0; index < orderNos.length; index++) {
            orders[index] = stakeOrderTable[orderNos[index]];
        }
    }

    function getMyAssociateAddress() public view returns (address) {
        return associateAddressTable[msg.sender];
    }


    function _bindAssociateAddress(address stakeAddress, address associateAddress) internal returns (address) {
        address storedAssociateAddress = associateAddressTable[stakeAddress];
        if (storedAssociateAddress == address(0)) {
            associateAddressTable[stakeAddress] = associateAddress;
            return associateAddress;
        }
        return storedAssociateAddress;
    }

    function _validateStakeParams(
        uint256 stakeAmount,
        uint256 tadeSlippage,
        uint256 addliquidityTTSlippage,
        uint256 addliquidityUSDTSlippage,
        bool isStakingUSDT
    ) internal view {
        require(tadeSlippage <= RATIO_DENOMINATOR, "Too large trade slippage");
        require(tadeSlippage > 0, "Too small trade slippage");
        require(addliquidityTTSlippage <= RATIO_DENOMINATOR, "Too large addliquidity TT slippage");
        require(addliquidityTTSlippage > 0, "Too small addliquidity TT slippage");
        require(addliquidityUSDTSlippage <= RATIO_DENOMINATOR, "Too large addliquidity USDT slippage");
        require(addliquidityUSDTSlippage > 0, "Too small addliquidity USDT slippage");
        if (isStakingUSDT) {
            require(stakeAmount >= minimumStakeForUSDTAmount, "Unmet minimum stake amount");
            require(stakeAmount <= maximumStakeForUSDTAmount, "Exceed maximum stake amount");
            require(USDT_TOKEN.balanceOf(msg.sender) >= stakeAmount, "Insufficient balance");
        }else {
            require(stakeAmount >= minimumStakeForTTAmount, "Unmet minimum stake amount");
            require(stakeAmount <= maximumStakeForTTAmount, "Exceed maximum stake amount");
            require(TT_TOKEN.balanceOf(msg.sender) >= stakeAmount, "Insufficient balance");
        }
    }

    function _executeStakeForUSDT(
        uint256 stakeAmount,
        uint256 tadeSlippage,
        uint256 addliquidityTTSlippage,
        uint256 addliquidityUSDTSlippage
    ) internal returns (StakeResult memory result) {
        uint256 preFeeAmount = stakeAmount * stakeForUSDTPreFeeRatio / RATIO_DENOMINATOR;
        uint256 actualAmount = stakeAmount - preFeeAmount;
        require(actualAmount > 0, "Invalid actual amount");
        result.preFeeAmount = preFeeAmount;

        address[] memory path = _USDTtoTTPath();
        if (preFeeAmount > 0) {
            uint256 preFeeExchangeAmount = _swapUSDTtoTT(preFeeAmount, tadeSlippage, path);
            bool transferFeeResult = TT_TOKEN.transfer(feeReceiverAddress, preFeeExchangeAmount);
            require(transferFeeResult, "Transfer fee failure");
        }

        uint256 buyAmount = actualAmount / 2;
        require(buyAmount > 0, "Invalid buy amount");
        uint256 addLiquidityUSDTAmount = actualAmount - buyAmount;
        require(addLiquidityUSDTAmount > 0, "Invalid add liquidity amount");

        result.tradeTTAmount = _swapUSDTtoTT(buyAmount, tadeSlippage, path);
        result.tradeUSDTAmount = 0;
        (result.addedTTAmount, result.addedUSDTAmount, result.liquidityTokenAmount) = _addUSDTAndTTLiquidity(
            addLiquidityUSDTAmount,
            result.tradeTTAmount,
            addliquidityUSDTSlippage,
            addliquidityTTSlippage
        );
    }

    function _executeStakeForTT(
        uint256 stakeAmount,
        uint256 tadeSlippage,
        uint256 addliquidityTTSlippage,
        uint256 addliquidityUSDTSlippage
    ) internal returns (StakeResult memory result) {
        uint256 preFeeAmount = stakeAmount * stakeForTTPreFeeRatio / RATIO_DENOMINATOR;
        uint256 actualAmount = stakeAmount - preFeeAmount;
        require(actualAmount > 0, "Invalid actual amount");
        result.preFeeAmount = preFeeAmount;
        address[] memory path = _TTtoUSDTPath();
        if (preFeeAmount > 0) {
            bool transferFeeResult = TT_TOKEN.transfer(feeReceiverAddress, result.preFeeAmount);
            require(transferFeeResult, "Transfer fee failure");
        }

        uint256 sellAmount = actualAmount / 2;
        require(sellAmount > 0, "Invalid buy amount");
        uint256 addLiquidityTTAmount = actualAmount - sellAmount;
        require(addLiquidityTTAmount > 0, "Invalid add liquidity amount");

        result.tradeUSDTAmount = _swapTTtoUSDT(sellAmount, tadeSlippage, path);
        result.tradeTTAmount = 0;
        (result.addedTTAmount, result.addedUSDTAmount, result.liquidityTokenAmount) = _addUSDTAndTTLiquidity(
            result.tradeUSDTAmount,
            addLiquidityTTAmount,
            addliquidityUSDTSlippage,
            addliquidityTTSlippage
        );
    }



    function _USDTtoTTPath() internal view returns (address[] memory path) {
        path = new address[](2);
        path[0] = address(USDT_TOKEN);
        path[1] = address(TT_TOKEN);
    }
    function _TTtoUSDTPath() internal view returns (address[] memory path) {
        path = new address[](2);
        path[0] = address(TT_TOKEN);
        path[1] = address(USDT_TOKEN);
    }

    function _swapUSDTtoTT(
        uint256 usdtAmount,
        uint256 tadeSlippage,
        address[] memory path
    ) internal returns (uint256 ttAmount) {
        _approveIfNeeded(USDT_TOKEN, usdtAmount);
        uint256[] memory amounts = PANCAKE_ROUTER.swapExactTokensForTokens(
            usdtAmount,
            _amountOutMin(usdtAmount, path, tadeSlippage),
            path,
            address(this),
            block.timestamp
        );
        ttAmount = amounts[amounts.length - 1];
    }
    function _swapTTtoUSDT(
        uint256 ttAmount,
        uint256 tadeSlippage,
        address[] memory path
    ) internal returns (uint256 usdtAmount) {
        _approveIfNeeded(TT_TOKEN, ttAmount);
        uint256[] memory amounts = PANCAKE_ROUTER.swapExactTokensForTokens(
            ttAmount,
            _amountOutMin(ttAmount, path, tadeSlippage),
            path,
            address(this),
            block.timestamp
        );
        usdtAmount = amounts[amounts.length - 1];
    }

    function _addUSDTAndTTLiquidity(
        uint256 usdtAmount,
        uint256 ttAmount,
        uint256 addliquidityUSDTSlippage,
        uint256 addliquidityTTSlippage
    ) internal returns (uint256 addedTTAmount, uint256 addedUSDTAmount, uint256 liquidityTokenAmount) {
        uint256 minAddliquidityTTAmount = ttAmount * addliquidityTTSlippage / RATIO_DENOMINATOR;
        uint256 minAddliquidityUSDTAmount = usdtAmount * addliquidityUSDTSlippage / RATIO_DENOMINATOR;
        require(minAddliquidityTTAmount > 0, "Invalid add liquidity TT min amount");
        require(minAddliquidityUSDTAmount > 0, "Invalid add liquidity USDT min amount");

        _approveIfNeeded(TT_TOKEN, ttAmount);
        _approveIfNeeded(USDT_TOKEN, usdtAmount);

        (addedTTAmount, addedUSDTAmount, liquidityTokenAmount) = PANCAKE_ROUTER.addLiquidity(
            address(TT_TOKEN),
            address(USDT_TOKEN),
            ttAmount,
            usdtAmount,
            minAddliquidityTTAmount,
            minAddliquidityUSDTAmount,
            address(this),
            block.timestamp
        );
    }

    function _removeUSDTAndTTLiquidity(
        uint256 liquidityTokenAmount,
        uint256 removeLiquidityUSDTSlippage,
        uint256 removeLiquidityTTSlippage
    ) internal returns (uint256 redeemUSDTAmount, uint256 redeemTTAmount) {
        require(liquidityTokenAmount > 0, "Invalid liquidity amount");
        address pairAddress = _TTUSDTPairAddress();
        (uint256 minTTAmount, uint256 minUSDTAmount) = _removeLiquidityMinAmounts(
            pairAddress,
            liquidityTokenAmount,
            removeLiquidityUSDTSlippage,
            removeLiquidityTTSlippage
        );
        _approveIfNeeded(IERC20(pairAddress), liquidityTokenAmount);
        (uint256 removedTTAmount, uint256 removedUSDTAmount) = PANCAKE_ROUTER.removeLiquidity(
            address(TT_TOKEN),
            address(USDT_TOKEN),
            liquidityTokenAmount,
            minTTAmount,
            minUSDTAmount,
            address(this),
            block.timestamp
        );
        redeemUSDTAmount = removedUSDTAmount;
        redeemTTAmount = removedTTAmount;
    }

    function _removeLiquidityMinAmounts(
        address pairAddress,
        uint256 liquidityTokenAmount,
        uint256 removeLiquidityUSDTSlippage,
        uint256 removeLiquidityTTSlippage
    ) internal view returns (uint256 minTTAmount, uint256 minUSDTAmount) {
        IPancakePair pair = IPancakePair(pairAddress);
        (uint112 reserve0, uint112 reserve1,) = pair.getReserves();
        uint256 totalSupply = pair.totalSupply();
        require(totalSupply > 0, "Invalid pair supply");

        address token0 = pair.token0();
        uint256 expectedTTAmount;
        uint256 expectedUSDTAmount;
        if (token0 == address(TT_TOKEN)) {
            expectedTTAmount = liquidityTokenAmount * uint256(reserve0) / totalSupply;
            expectedUSDTAmount = liquidityTokenAmount * uint256(reserve1) / totalSupply;
        } else {
            require(token0 == address(USDT_TOKEN), "Invalid pair token");
            expectedTTAmount = liquidityTokenAmount * uint256(reserve1) / totalSupply;
            expectedUSDTAmount = liquidityTokenAmount * uint256(reserve0) / totalSupply;
        }

        minTTAmount = expectedTTAmount * removeLiquidityTTSlippage / RATIO_DENOMINATOR;
        minUSDTAmount = expectedUSDTAmount * removeLiquidityUSDTSlippage / RATIO_DENOMINATOR;
        require(minTTAmount > 0, "Invalid remove TT min amount");
        require(minUSDTAmount > 0, "Invalid remove USDT min amount");
    }

    function _TTUSDTPairAddress() internal view returns (address) {
        address pairAddress = IPancakeFactory(PANCAKE_ROUTER.factory()).getPair(address(TT_TOKEN), address(USDT_TOKEN));
        require(pairAddress != address(0), "Pair not found");
        return pairAddress;
    }

    function _validateSlippage(uint256 slippage) internal pure {
        require(slippage <= RATIO_DENOMINATOR, "Too large slippage");
        require(slippage > 0, "Too small slippage");
    }

    function _approveIfNeeded(IERC20 token, uint256 amount) internal {
        uint256 currentAllowance = token.allowance(address(this), address(PANCAKE_ROUTER));
        if (currentAllowance < amount) {
            if (currentAllowance > 0) {
                bool resetResult = token.approve(address(PANCAKE_ROUTER), 0);
                require(resetResult, "Approve reset failure");
            }
            bool approveResult = token.approve(address(PANCAKE_ROUTER), type(uint256).max);
            require(approveResult, "Approve failure");
        }
    }

    function _quoteFinalAmount(uint256 amountIn, address[] memory path) internal view returns (uint256) {
        require(amountIn > 0, "Invalid quote amount");
        uint256[] memory amounts = PANCAKE_ROUTER.getAmountsOut(amountIn, path);
        uint256 outputAmount = amounts[amounts.length - 1];
        require(outputAmount > 0, "Invalid quote output");
        return outputAmount;
    }

    function _amountOutMin(uint256 amountIn, address[] memory path, uint256 slippage) internal view returns (uint256) {
        uint256 amountOut = _quoteFinalAmount(amountIn, path);
        uint256 amountOutMin = amountOut * slippage / RATIO_DENOMINATOR;
        require(amountOutMin > 0, "Invalid out min amount");
        return amountOutMin;
    }
}
