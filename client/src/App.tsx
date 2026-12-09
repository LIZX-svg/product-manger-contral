import WukanListPage from './pages/WukanPage/WukanListPage';
import WukanDetailPage from './pages/WukanPage/WukanDetailPage';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';

import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage/LoginPage';
import MonthlyTasksPage from './pages/MonthlyTasksPage/MonthlyTasksPage';
import ConceptPoolPage from './pages/ConceptPoolPage/ConceptPoolPage';
import ConceptDetailPage from './pages/ConceptDetailPage/ConceptDetailPage';
import ConceptComparePage from './pages/ConceptComparePage/ConceptComparePage';
import MonthlyReportPage from './pages/MonthlyReportPage/MonthlyReportPage';
import GeneratorPage from './pages/GeneratorPage/GeneratorPage';
import ProposalListPage from './pages/ProposalListPage/ProposalListPage';
import ProposalDetailPage from './pages/ProposalDetailPage/ProposalDetailPage';
import OpportunityLibraryPage from './pages/OpportunityLibraryPage/OpportunityLibraryPage';
import OpportunityDetailPage from './pages/OpportunityDetailPage/OpportunityDetailPage';
import SourceManagementPage from './pages/SourceManagementPage/SourceManagementPage';
import NotFound from './pages/NotFound/NotFound';

function LegacyResearchRedirect() {
  const { conceptId } = useParams();
  const search = conceptId ? new URLSearchParams({ conceptId }).toString() : '';
  return <Navigate to={{ pathname: '/research-projects', search }} replace />;
}

const App = () => {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<MonthlyTasksPage />} />
          <Route path="monthly-tasks" element={<MonthlyTasksPage />} />
          <Route path="research-projects" element={<WukanListPage />} />
          <Route path="research-projects/:id" element={<WukanDetailPage />} />
          <Route path="concepts" element={<ConceptPoolPage />} />
          <Route path="concepts/compare" element={<ConceptComparePage />} />
          <Route path="concepts/:id" element={<ConceptDetailPage />} />
          <Route path="deep-research/:conceptId?" element={<LegacyResearchRedirect />} />
          <Route path="report" element={<MonthlyReportPage />} />
          <Route path="generator" element={<GeneratorPage />} />
          <Route path="proposals" element={<ProposalListPage />} />
          <Route path="proposals/:id" element={<ProposalDetailPage />} />
          <Route path="opportunity-library" element={<OpportunityLibraryPage />} />
          <Route path="opportunity-library/:id" element={<OpportunityDetailPage />} />
          <Route path="sources" element={<SourceManagementPage />} />
          <Route path="auto-generation" element={<Navigate to="/monthly-tasks" replace />} />
          <Route path="trends" element={<Navigate to="/opportunity-library" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default App;
