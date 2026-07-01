import { useState, useEffect, useRef } from 'react';
import {io} from 'socket.io-client'
import {
  useNavigate,
  useParams,
  Link
} from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './auth.jsx';
export function Login() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [selectedRole, setSelectedRole] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      const u = await api.post('/login', {
        username,
        password,
        role: selectedRole,
      });
      localStorage.setItem(
        'token',
        u.token
      );
      setUser(u);
      if (u.role === 'Employee') {
        nav('/history');
      } else {
        nav('/users');
      }
    } catch (err) {
      setError(err.message);
    }
  };
  if (!selectedRole) {
    return (
      <div className="card">
        <h2>Select Login Type</h2>
        <div className="role-buttons">
          <button onClick={() => setSelectedRole('Admin')}>
            Login as Admin
          </button>
          <button onClick={() => setSelectedRole('Manager')}>
            Login as Manager
          </button>
          <button onClick={() => setSelectedRole('Employee')}>
            Login as Employee
          </button>
        </div>
      </div>
    );
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>{selectedRole} Login</h2>
      <input
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="username"
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="password"
      />
      <button type="submit">
        Sign in
      </button>
      <button
        type="button"
        onClick={() => setSelectedRole('')}
      >
        Back
      </button>
      {error && (
        <p className="error">
          {error}
        </p>
      )}
    </form>
  );
}
export function Users() {
  const { user } = useAuth();

  const [users, setUsers] = useState([]);

  const [roles, setRoles] = useState([]);

  const [departments, setDepartments] = useState([]);

  const [showCreate, setShowCreate] = useState(false);

  const load = () => {

    api.get('/users').then(setUsers);

    api.get('/roles').then(setRoles);

    api.get('/departments').then(setDepartments);
  };

  useEffect(load, []);

  const isAdmin = user.role === 'Admin';

  const changeRole = async (id, roleId) => {

    await api.put(
      `/users/${id}/role`,
      { roleId: Number(roleId) }
    );

    load();
  };

  const removeUser = async (id) => {

    if (!confirm('Delete this user?')) {
      return;
    }

    await api.del(`/users/${id}`);

    load();
  };

  return (

    <div className="card">

      <div className="row">

        <h2>Users</h2>

        {isAdmin && (

          <button
            onClick={() => setShowCreate(!showCreate)}
          >
            {showCreate
              ? 'Cancel'
              : '+ Create Account'}
          </button>

        )}

      </div>

      {showCreate && (

        <CreateUserForm
          roles={roles}
          departments={departments}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />

      )}

      <table>

        <thead>

          <tr>
            <th>Username</th>
            <th>Role</th>
            <th>Department</th>
            <th></th>
          </tr>

        </thead>

        <tbody>

          {users.map(u => (

            <tr key={u.id}>

              <td>{u.username}</td>

              <td>

                {isAdmin ? (

                  <select
                    value={u.roleId}
                    onChange={(e) =>
                      changeRole(
                        u.id,
                        e.target.value
                      )
                    }
                  >

                    {roles.map(r => (

                      <option
                        key={r.id}
                        value={r.id}
                      >
                        {r.name}
                      </option>

                    ))}

                  </select>

                ) : (

                  u.role

                )}

              </td>

              <td>

                <span className="badge">
                  {u.department || '-'}
                </span>

              </td>

              <td>

                {(

                  user.role === 'Admin'

                  ||

                  (
                    user.role === 'Manager'
                    &&
                    u.role !== 'Admin'
                  )

                ) && (

                  <>

                    <Link to={`/transfer/${u.id}`}>
                      Transfer
                    </Link>

                    {user.role === 'Admin' && (

                      <>

                        {' · '}

                        <a
                          href="#"
                          onClick={(e) => {

                            e.preventDefault();

                            removeUser(u.id);
                          }}
                        >
                          Delete
                        </a>

                      </>

                    )}

                  </>

                )}

              </td>

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}


function CreateUserForm({
  roles,
  departments,
  onCreated
}) {

  const [form, setForm] = useState({
    username: '',
    password: '',
    roleId: '',
    departmentId: ''
  });

  const [error, setError] = useState('');

  const set = (k) => (e) =>
    setForm({
      ...form,
      [k]: e.target.value
    });

  const submit = async (e) => {

    e.preventDefault();

    try {

      await api.post('/users', {

        username: form.username,

        password: form.password,

        roleId: Number(form.roleId),

        departmentId: Number(form.departmentId),
      });

      onCreated();

    } catch (err) {

      setError(err.message);
    }
  };

  return (

    <form
      onSubmit={submit}
      className="inline-form"
    >

      <input
        placeholder="username"
        value={form.username}
        onChange={set('username')}
        required
      />

      <input
        placeholder="password"
        type="password"
        value={form.password}
        onChange={set('password')}
        required
      />

      <select
        value={form.roleId}
        onChange={set('roleId')}
        required
      >

        <option value="">
          role...
        </option>

        {roles.map(r => (

          <option
            key={r.id}
            value={r.id}
          >
            {r.name}
          </option>

        ))}

      </select>

      <select
        value={form.departmentId}
        onChange={set('departmentId')}
        required
      >

        <option value="">
          department...
        </option>

        {departments.map(d => (

          <option
            key={d.id}
            value={d.id}
          >
            {d.name}
          </option>

        ))}

      </select>

      <button type="submit">
        Create
      </button>

      {error && (
        <span className="error">
          {error}
        </span>
      )}

    </form>
  );
}


export function Departments() {

  const { user } = useAuth();

  const isAdmin = user.role === 'Admin';

  const [items, setItems] = useState([]);

  const load = () => {
    api.get('/departments').then(setItems);
  };

  useEffect(load, []);

  const removeDepartment = async (id) => {

    await api.del(`/departments/${id}`);

    load();
  };

  return (

    <div className="card">

      <div className="row">

        <h2>Departments</h2>

        {isAdmin && (

          <button
            onClick={() => {

              const dept = prompt(
                'Enter department name'
              );

              if (!dept) return;

              api.post('/departments', {
                name: dept
              }).then(load);
            }}
          >
            + New Department
          </button>

        )}

      </div>

      <table>

        <thead>

          <tr>
            <th>Name</th>
            {isAdmin && <th></th>}
          </tr>

        </thead>

        <tbody>

          {items.map(d => (

            <tr key={d.id}>

              <td>{d.name}</td>

              {isAdmin && (

                <td>

                  <button
                    onClick={() =>
                      removeDepartment(d.id)
                    }
                  >
                    Delete
                  </button>

                </td>

              )}

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}


export function Transfer() {

  const { id } = useParams();

  const nav = useNavigate();

  const [users, setUsers] = useState([]);

  const [departments, setDepartments] = useState([]);

  const [toDepartmentId, setTo] = useState('');

  const [notes, setNotes] = useState('');

  const [error, setError] = useState('');

  useEffect(() => {

    api.get('/users').then(setUsers);

    api.get('/departments').then(setDepartments);

  }, []);

  const employee = users.find(
    u => u.id === Number(id)
  );

  if (!employee) {

    return (
      <div className="card">
        Loading employee…
      </div>
    );
  }

  const submit = async (e) => {

    e.preventDefault();

    try {

      await api.post(`/transfer/${id}`, {

        toDepartmentId: Number(toDepartmentId),

        notes,
      });

      nav('/users');

    } catch (err) {

      setError(err.message);
    }
  };

  return (

    <form
      className="card"
      onSubmit={submit}
    >

      <h2>
        Transfer {employee.username}
      </h2>

      <p>
        Currently in:
        <span className="badge">
          {employee.department || '—'}
        </span>
      </p>

      <select
        value={toDepartmentId}
        onChange={(e) => setTo(e.target.value)}
        required
      >

        <option value="">
          Choose new department…
        </option>

        {departments
          .filter(
            d => d.id !== employee.departmentId
          )
          .map(d => (

            <option
              key={d.id}
              value={d.id}
            >
              {d.name}
            </option>

          ))}

      </select>

      <textarea
        placeholder="Notes (optional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      <button type="submit">
        Confirm Transfer
      </button>

      {error && (
        <p className="error">
          {error}
        </p>
      )}

    </form>
  );
}


export function History() {

  const { user } = useAuth();

  const [logs, setLogs] = useState([]);

  const isAdminOrManager =
    user.role === 'Admin' ||
    user.role === 'Manager';

  const [myOnly, setMyOnly] =
    useState(!isAdminOrManager);

  useEffect(() => {

    const url = myOnly
      ? '/my-transfers'
      : '/transfers';

    api.get(url).then(setLogs);

  }, [myOnly]);

  return (

    <div className="card">

      <div className="row">

        <div>

          <h2>
            {myOnly
              ? 'My Transfer History'
              : 'All Transfer History'}
          </h2>

          <p>
            Current Department:
            <b> {user.department} </b>
          </p>

        </div>

        {isAdminOrManager && (

          <label>

            <input
              type="checkbox"
              checked={myOnly}
              onChange={(e) =>
                setMyOnly(e.target.checked)
              }
            />

            {' '}Show only my transfers

          </label>

        )}

      </div>

      <table>

        <thead>

          <tr>

            <th>When</th>

            {!myOnly && (
              <th>Employee</th>
            )}

            <th>From</th>

            <th>To</th>

            <th>By</th>

            <th>Notes</th>

          </tr>

        </thead>

        <tbody>

          {logs.map(l => (

            <tr key={l.id}>

              <td>
                {new Date(
                  l.createdAt
                ).toLocaleString()}
              </td>

              {!myOnly && (
                <td>{l.employee}</td>
              )}

              <td>{l.from || '—'}</td>

              <td>{l.to}</td>

              <td>{l.admin}</td>

              <td>{l.notes || ''}</td>

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}
export function Chat() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const ws = useRef(null);
  const bottomRef = useRef(null);
  useEffect(() => {
    api.get('/chat-users').then(setUsers);
    const token = sessionStorage.getItem('token');
    const socket = io('http://127.0.0.1:4000', {
      auth: { token, userId: user.id }
    });
    socket.on('receive_message', (msg) => {
      setMessages(prev => {
        if (prev.some(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });
    ws.current = socket;
    return () => socket.disconnect();
  }, []);

  useEffect(() => {
    if (!selected) return;
    api.get(`/messages/${selected.id}`).then(fetched => {
      setMessages(prev => {
        const ids = new Set(fetched.map(m => m.id));
        const liveOnly = prev.filter(m => !ids.has(m.id));
        return [...fetched, ...liveOnly];
      });
    });
  }, [selected]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = (e) => {
    e.preventDefault();
    if (!text.trim() || !selected || !ws.current) return;
    ws.current.emit('send_message', { to: selected.id, text });
    setText('');
  };

  const visibleMessages = messages.filter(
    m =>
      (m.from === user.id && m.to === selected?.id) ||
      (m.from === selected?.id && m.to === user.id)
  );

  return (
    <div className="chat-layout">

      <div className="chat-sidebar">
        <h3>People</h3>
        {users.map(u => (
          <div
            key={u.id}
            className={`chat-user ${selected?.id === u.id ? 'active' : ''}`}
            onClick={() => setSelected(u)}
          >
            <span className="chat-username">{u.username}</span>
            <span className="badge">{u.role}</span>
          </div>
        ))}
      </div>

      <div className="chat-window">
        {!selected ? (
          <div className="chat-empty">Select a person to start chatting</div>
        ) : (
          <>
            <div className="chat-header">
              {selected.username} <span className="badge">{selected.role}</span>
            </div>

            <div className="chat-messages">
              {visibleMessages.map(m => (
                <div
                  key={m.id}
                  className={`chat-bubble ${m.from === user.id ? 'mine' : 'theirs'}`}
                >
                  <span className="bubble-text">{m.text}</span>
                  <span className="bubble-time">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            <form className="chat-input-row" onSubmit={send}>
              <input
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Type a message…"
                autoFocus
              />
              <button type="submit">Send</button>
            </form>
          </>
        )}
      </div>

    </div>
  );
}
