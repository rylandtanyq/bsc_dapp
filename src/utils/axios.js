import axios from 'axios';
import { readAuthToken, writeAuthToken } from './authToken.js';

const apiClient = axios.create();
let authRefreshHandler = null;
let authRefreshPromise = null;

export function setAuthRefreshHandler(handler) {
    authRefreshHandler = typeof handler === 'function' ? handler : null;
}

function isUnauthorizedError(error) {
    const status = Number(error?.response?.status);
    const code = Number(error?.response?.data?.code);
    return status === 401 || code === 401;
}

function shouldSkipAuthRefresh(config = {}) {
    if (config._retryAuth || config.skipAuthRefresh) {
        return true;
    }

    const url = String(config.url || '');
    return /\/api\/member\/(isEnrolledAddress|enroll|singIn)\b/u.test(url);
}

async function refreshAuthToken() {
    if (!authRefreshHandler) {
        throw new Error('登录已过期，请重新连接钱包');
    }

    if (!authRefreshPromise) {
        authRefreshPromise = Promise.resolve()
            .then(() => authRefreshHandler())
            .finally(() => {
                authRefreshPromise = null;
            });
    }

    const authResult = await authRefreshPromise;
    const token = typeof authResult === 'string' ? authResult : authResult?.token;

    if (!token) {
        throw new Error('登录已过期，请重新登录');
    }

    return token;
}

apiClient.interceptors.request.use((config) => {
    const token = readAuthToken();

    if (token) {
        config.headers = {
            ...config.headers,
            Authorization: token,
        };
    }

    return config;
});

apiClient.interceptors.response.use(
    async (response) => {
        const config = response?.config;

        if (
            config &&
            Number(response?.data?.code) === 401 &&
            !shouldSkipAuthRefresh(config)
        ) {
            config._retryAuth = true;
            writeAuthToken('');

            const token = await refreshAuthToken();
            config.headers = {
                ...config.headers,
                Authorization: token,
            };

            return apiClient(config);
        }

        return response;
    },
    async (error) => {
        const config = error?.config;

        if (!config || !isUnauthorizedError(error) || shouldSkipAuthRefresh(config)) {
            return Promise.reject(error);
        }

        config._retryAuth = true;
        writeAuthToken('');

        const token = await refreshAuthToken();
        config.headers = {
            ...config.headers,
            Authorization: token,
        };

        return apiClient(config);
    },
);

async function createAxios(type, url, data) {
    if (type.toLocaleString() === 'get') {
        return await new Promise((res, rej) => {
            getAxios(url, data, res, rej)
        })
    } else if (type.toLocaleString() === 'delete') {
        return await new Promise((res, rej) => {
            deleteAxios(url, data, res, rej)
        })
    } else if (type.toLocaleString() === 'put') {
        return await new Promise((res, rej) => {
            putAxios(url, data, res, rej)
        })
    } else {
        return await new Promise((res, rej) => {
            postAxios(url, data, res, rej)
        })
    }
}


function getAxios(url, data = {}, res, rej) {
    apiClient.get(url, {
        params: data,
    }).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

function postAxios(url, data = {}, res, rej) {
    apiClient.post(url, data).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

function deleteAxios(url, data = {}, res, rej) {
    apiClient.delete(url, {
        params: data,
    }).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

function putAxios(url, data = {}, res, rej) {
    apiClient.put(url, data).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

export default createAxios
