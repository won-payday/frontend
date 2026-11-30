import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { HomePage } from '../pages/HomePage';
import { PlaceholderPage } from '../pages/PlaceholderPage';
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false }, mutations: { retry: false } } });
export function App() { return <QueryClientProvider client={queryClient}><BrowserRouter><Routes><Route element={<AppShell />}><Route index element={<HomePage />} /><Route path="onboarding" element={<PlaceholderPage title="첫 이용 설정" />} /><Route path="payday" element={<PlaceholderPage title="월급 배분 시작" />} /><Route path="allocation" element={<PlaceholderPage title="AI 배분안" />} /><Route path="execution" element={<PlaceholderPage title="계획 실행" />} /><Route path="dashboard" element={<PlaceholderPage title="대시보드" />} /><Route path="*" element={<PlaceholderPage title="페이지를 찾을 수 없어요" />} /></Route></Routes></BrowserRouter></QueryClientProvider>; }
