import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const TOKEN_KEY = "club_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((config) => {
  const t = getToken();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

export const fileUrl = (id) => `${API}/files/${id}?auth=${getToken()}`;
export const reportUrl = (matchId) => `${API}/matches/${matchId}/report.pdf?auth=${getToken()}&t=${Date.now()}`;
export const expensesReceiptUrl = (matchId) => `${API}/matches/${matchId}/expenses-receipt.pdf?auth=${getToken()}&t=${Date.now()}`;
export const kmReportUrl = (period, escalao) => `${API}/vehicle-logs/report.pdf?auth=${getToken()}&period=${period}&escalao=${escalao || "all"}&t=${Date.now()}`;

export const eur = (n) =>
  `${(Number(n) || 0).toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

export const apiError = (e) => {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || "").join(" ");
  return e?.message || "Ocorreu um erro.";
};
