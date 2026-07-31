import createAxios from "./axios";

export const baseURL = 'https://tts-lp.com/gateway';
export const sponsorBaseURL = 'https://at.tts-lp.com/backserver/api';


// 我的页面邀请数据
export const getInviteSummary = (address) => createAxios('get', `${baseURL}/stakeHub/getInviteSummary?address=${address}`);

// 我的邀请列表
export const queryPageInviteStakeOrder = (pageParams = {}, queryParams = {}) =>
    createAxios('get', `${baseURL}/stakeHub/queryPageInviteStakeOrder`, {
        ...pageParams,
        ...queryParams,
    });

// 质押记录
export const queryPageStakeOrder = (pageParams = {}, queryParams = {}) =>
    createAxios('get', `${baseURL}/stakeHub/queryStakeOrder`, {
        ...pageParams,
        ...queryParams,
    });

// BSC 代付报价
export const quoteBscSponsor = (datas) => createAxios('post', `${sponsorBaseURL}/api/bsc/sponsor/quote`, datas);

// BSC 代付提交
export const submitBscSponsor = (datas) => createAxios('post', `${sponsorBaseURL}/api/bsc/sponsor/submit`, datas);

// 查询钱包地址是否注册
export const isEnrolledAddress = (address) => createAxios('get', `${baseURL}/api/member/isEnrolledAddress`, { address });

// 用户注册
export const enroll = (datas) => createAxios('post', `${baseURL}/api/member/enroll`, datas);

// 用户登陆
export const singIn = (datas) => createAxios('post', `${baseURL}/api/member/singIn`, datas);

// 用户信息
export const meInfo = () => createAxios('get', `${baseURL}/api/member/meInfo`);
