import { Routes, Route } from 'react-router-dom';
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute.jsx';
import AppLayout from './components/AppLayout.jsx';
import Landing from './pages/Landing.jsx';
import Register from './pages/Register.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CreateMeeting from './pages/CreateMeeting.jsx';
import JoinMeeting from './pages/JoinMeeting.jsx';
import MeetingRoom from './pages/MeetingRoom.jsx';
import MeetingHistory from './pages/MeetingHistory.jsx';
import AttendanceReport from './pages/AttendanceReport.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/room/:code" element={<MeetingRoom />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/join" element={<JoinMeeting />} />
          <Route path="/history" element={<MeetingHistory />} />
          <Route element={<ProtectedRoute roles={['host']} />}>
            <Route path="/meetings/new" element={<CreateMeeting />} />
          </Route>
          <Route element={<ProtectedRoute roles={['host', 'admin']} />}>
            <Route path="/reports" element={<AttendanceReport />} />
            <Route path="/reports/:code" element={<AttendanceReport />} />
          </Route>
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="/admin" element={<AdminDashboard />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
