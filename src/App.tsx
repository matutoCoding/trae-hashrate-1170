import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Notification } from './components/Notification';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Home } from './pages/Home';
import { Display } from './pages/Display';
import { Login } from './pages/Login';
import { Staff } from './pages/Staff';
import { Admin } from './pages/Admin';

export default function App() {
  return (
    <Router>
      <Layout>
        <Notification />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/display" element={<Display />} />
          <Route path="/login" element={<Login />} />
          <Route
            path="/staff"
            element={
              <ProtectedRoute requireStaff>
                <Staff />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <Admin />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<div className="text-center py-20"><h2 className="text-2xl font-bold text-gray-600">页面不存在</h2></div>} />
        </Routes>
      </Layout>
    </Router>
  );
}
