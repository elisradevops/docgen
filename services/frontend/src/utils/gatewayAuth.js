// The gateway only answers signed-in Azure DevOps users. Every request to it carries the user's
// collection and token; download links, which cannot carry headers, are signed by the gateway.
import axios from 'axios';
import C from '../store/constants';

let credentials = { orgUrl: '', token: '' };
let installed = false;

const gatewayPath = (url) => {
  const base = C.jsonDocument_url;
  return base && typeof url === 'string' && url.startsWith(`${base}/`) ? url.slice(base.length) : null;
};

export const setGatewayCredentials = (orgUrl, token) => {
  credentials = { orgUrl: orgUrl || '', token: token || '' };
  if (installed || !axios.interceptors) return;
  installed = true;
  axios.interceptors.request.use((config) => {
    if (gatewayPath(config.url) !== null && credentials.token && !config.headers['X-Ado-PAT']) {
      config.headers['X-Ado-Org-Url'] = credentials.orgUrl;
      config.headers['X-Ado-PAT'] = credentials.token;
    }
    return config;
  });
};

/** The same addresses, with gateway download links signed so a browser can open them. */
export const signLinks = async (urls) => {
  const paths = urls.map(gatewayPath).filter((path) => path !== null);
  if (!paths.length) return urls;
  try {
    const { data } = await axios.post(`${C.jsonDocument_url}/links/sign`, { paths });
    return urls.map((url) => {
      const signed = data?.links?.[gatewayPath(url)];
      return signed ? `${C.jsonDocument_url}${signed}` : url;
    });
  } catch {
    return urls;
  }
};

export const openSignedLink = async (url) => {
  const [signed] = await signLinks([url]);
  window.location.assign(signed);
};
