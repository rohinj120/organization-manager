import { useState, useEffect } from "react";
import{
  Routes, 
  Route, 
  Link, 
  Navigate, 
  UseNavigate,
  useNavigate
} from 'react-router-dom';
import {api} from './api.js';
import{
  AuthContext,
  useAuth
} from './auth.jsx';
import {
  Login, 
  Users, 
  Departments,
  Transfer, 
  History, 
  ChatList, 
  ChatRoom,
} from './pages.jsx'
export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get('/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);
  if (loading) {
    return (
      <div className="loading">
        Loading...
      </div>
    );
  }
  const notEmployee = (u) => {
    return u.role !== 'Employee';
  };
  return (

    <AuthContext.Provider value={{ user, setUser }}>

      <div className="app">

        {user && <NavBar />}

        <Routes>

          <Route
            path="/login"
            element={
              user
                ? <Navigate to={landingFor(user)} />
                : <Login />
            }
          />

          <Route
            path="/users"
            element={
              user && notEmployee(user)
                ? <Users />
                : <Navigate to={user ? '/history' : '/login'} />
            }
          />

          <Route
            path="/departments"
            element={
              user?.role === 'Admin'
                ? <Departments />
                : <Navigate to={user ? landingFor(user) : '/login'} />
            }
          />

          <Route
            path="/transfer/:id"
            element={
              user &&
              (user.role === 'Admin' ||
               user.role === 'Manager')
                ? <Transfer />
                : <Navigate to={user ? landingFor(user) : '/login'} />
            }
          />

          <Route
            path="/history"
            element={
              user
                ? <History />
                : <Navigate to="/login" />
            }
          />

          <Route
            path="/chat"
            element={
              user
                ? <ChatList />
                : <Navigate to="/login" />
            }
            />

          <Route
            path="/chat/:userId"
            element={
              user
                ? <ChatRoom />
                : <Navigate to="/login" />
            }
            />


          <Route
            path="*"
            element={
              <Navigate to={user ? landingFor(user) : '/login'} />
            }
          />

        </Routes>

      </div>

    </AuthContext.Provider>
  );
}
function NavBar() {
  const {user, setUser} = useAuth();
  const nav = useNavigate();
  const logout = async () => {
    localStorage.removeItem('token');
    setUser(null);
    nav('/login');
  };
  return (
    <nav className="navbar">
      {(user.role === 'Admin' ||
        user.role === 'Manager') && (
        <Link to= "/users">
            Users
        </Link>
      )}
      {user.role=== 'Admin' && (
        <Link to="/departments">
          Departments
        </Link>
      )}
      <Link to="/history">
        History
      </Link>
      <Link to="/chat">
        Chat
      </Link>
      <span className="spacer" />
      <span className="who">
        {user.username} ({user.role})
      </span>
      <button onClick={logout}>
        Logout
      </button>
    </nav>
  );
}