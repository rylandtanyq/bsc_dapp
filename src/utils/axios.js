import axios from 'axios';
import { getAuthHeaders } from './authToken.js';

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
    axios.get(url, {
        params: data,
        headers: getAuthHeaders(),
    }).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

function postAxios(url, data = {}, res, rej) {
    axios.post(url, data, {
        headers: getAuthHeaders(),
    }).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

function deleteAxios(url, data = {}, res, rej) {
    axios.delete(url, {
        params: data,
        headers: getAuthHeaders(),
    }).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

function putAxios(url, data = {}, res, rej) {
    axios.put(url, data, {
        headers: getAuthHeaders(),
    }).then(({ data }) => {
        res(data)
    }).catch(err => {
        rej(err)
    })
}

export default createAxios
