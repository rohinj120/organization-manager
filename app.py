import os
import socketio
from fastapi import FastAPI, Request, HTTPException, Body, Header
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import IntegrityError
from jose import jwt, JWTError
from datetime import datetime, timedelta
import bcrypt
import json
from dotenv import load_dotenv
from models import (
    Base,
    engine,
    SessionLocal,
    Role,
    Department,
    User,
    TransferLog,
    Message
)
# ENV
load_dotenv()
JWT_SECRET = os.getenv('JWT_SECRET', 'super_secret_jwt_key')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRE_HOURS = 24

# CORS - allow both local dev and production frontend
FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173')
ALLOWED_ORIGINS = [origin.strip() for origin in FRONTEND_URL.split(',')]

# APP
app = FastAPI()

sio = socketio.AsyncServer(async_mode='asgi', cors_allowed_origins=ALLOWED_ORIGINS)
combined_app = socketio.ASGIApp(sio, app)

sid_to_user = {}
user_to_sid = {}

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*']
)
# DATABASE
def open_db():
    return SessionLocal()
# JWT
def create_token(user):
    payload = {
        'user_id': user.id,
        'role': user.role.name,
        'exp': datetime.utcnow() + timedelta(hours=JWT_EXPIRE_HOURS)
    }
    return jwt.encode(
        payload,
        JWT_SECRET,
        algorithm=JWT_ALGORITHM
    )
# AUTH
def get_current_user(
    authorization: str = Header(None)
):
    if not authorization:
        raise HTTPException(
            status_code=401,
            detail='Missing token'
        )
    try:
        token = authorization.replace(
            'Bearer ',
            ''
        )
        payload = jwt.decode(
            token,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM]
        )
        return payload
    except JWTError:
        raise HTTPException(
            status_code=401,
            detail='Invalid token'
        )
def check_admin(user_data):
    if user_data['role'] != 'Admin':
        raise HTTPException(
            status_code=403,
            detail='Admins only'
        )
def check_admin_or_manager(user_data):
    if user_data['role'] not in (
        'Admin',
        'Manager'
    ):
        raise HTTPException(
            status_code=403,
            detail='Admins and Managers only'
        )
# LOGIN
@app.post('/api/login')
async def login(request: Request):
    data = await request.json()
    username = data.get('username', '')
    password = data.get('password', '')
    selected_role = data.get('role', '')
    db = open_db()
    user = db.query(User).filter_by(
        username=username
    ).first()
    if not user:
        db.close()
        raise HTTPException(
            status_code=401,
            detail='Invalid username or password'
        )
    if not bcrypt.checkpw(
        password.encode(),
        user.password_hash.encode()
    ):
        db.close()
        raise HTTPException(
            status_code=401,
            detail='Invalid username or password'
        )
    if user.role.name != selected_role:
        db.close()
        raise HTTPException(
            status_code=403,
            detail='Incorrect portal selected'
        )
    token = create_token(user)
    result = {
        'token': token,
        'id': user.id,
        'username': user.username,
        'role': user.role.name,
        'department': user.department.name if user.department else None,
    }
    db.close()
    return result
# CURRENT USER
@app.get('/api/me')
def me(
    authorization: str = Header(None)
):
    user_data = get_current_user(
        authorization
    )
    db = open_db()
    user = db.get(
        User,
        user_data['user_id']
    )
    result = {
        'id': user.id,
        'username': user.username,
        'role': user.role.name,
        'department': user.department.name if user.department else None,
    }
    db.close()
    return result
# USERS
@app.get('/api/users')
def list_users(
    authorization: str = Header(None)
):
    user_data = get_current_user(
        authorization
    )
    check_admin_or_manager(user_data)
    db = open_db()
    users = db.query(User).order_by(
        User.username
    ).all()
    result = []
    for u in users:
        result.append({
            'id': u.id,
            'username': u.username,
            'role': u.role.name if u.role else None,
            'department': u.department.name if u.department else None,
            'roleId': u.role_id,
            'departmentId': u.department_id,
        })
    db.close()
    return result
@app.post('/api/users')
async def create_user(
    request: Request,
    data: dict = Body(...)
):
    user_data = get_current_user(
        request.headers.get('Authorization')
    )
    check_admin(user_data)
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        raise HTTPException(
            status_code=400,
            detail='Username and password required'
        )
    pw_hash = bcrypt.hashpw(
        password.encode(),
        bcrypt.gensalt()
    ).decode()
    db = open_db()
    user = User(
        username=username,
        password_hash=pw_hash,
        role_id=data.get("roleId"),
        department_id=data.get("departmentId")
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        db.close()
        raise HTTPException(
            status_code=400,
            detail='Username already exists'
        )
    user_id = user.id
    db.close()
    return {
        'id': user_id
    }
@app.put('/api/users/{id}/role')
async def update_role(
    id: int,
    request: Request
):
    user_data = get_current_user(
        request.headers.get('Authorization')
    )
    check_admin(user_data)
    data = await request.json()
    db = open_db()
    user = db.get(User, id)
    if not user:
        db.close()
        raise HTTPException(
            status_code=404,
            detail='User not found'
        )
    user.role_id = data.get('roleId')
    db.commit()
    db.close()
    return {'ok': True}
@app.delete('/api/users/{id}')
def delete_user(
    id: int,
    request: Request
):
    user_data = get_current_user(
        request.headers.get('Authorization')
    )
    check_admin(user_data)
    db = open_db()
    user = db.get(User, id)
    if not user:
        db.close()
        raise HTTPException(
            status_code=404,
            detail='User not found'
        )
    db.query(TransferLog).filter(
        (TransferLog.employee_id == id) |
        (TransferLog.admin_id == id)
    ).delete()
    db.delete(user)
    db.commit()
    db.close()
    return {'ok': True}
# DEPARTMENTS
@app.get('/api/departments')
def list_departments(
    authorization: str = Header(None)
):
    get_current_user(authorization)
    db = open_db()
    items = db.query(Department).order_by(
        Department.name
    ).all()
    result = [
        {
            'id': d.id,
            'name': d.name
        }
        for d in items
    ]
    db.close()
    return result
@app.post('/api/departments')
async def create_department(
    request: Request
):
    user_data = get_current_user(
        request.headers.get('Authorization')
    )
    check_admin(user_data)
    data = await request.json()
    db = open_db()
    dept = Department(
       name=data.get('name')
    )
    db.add(dept)
    db.commit()
    db.close()
    return {'ok': True}
@app.delete('/api/departments/{id}')
def delete_department(
    id: int,
    request: Request
):
    user_data = get_current_user(
        request.headers.get('Authorization')
    )
    check_admin(user_data)
    db = open_db()
    dept = db.get(Department, id)
    if not dept:
        db.close()
        raise HTTPException(
            status_code=404,
            detail='Department not found'
        )
    db.delete(dept)
    db.commit()
    db.close()
    return {'ok': True}
# ROLES
@app.get('/api/roles')
def list_roles(
    authorization: str = Header(None)
):
    get_current_user(authorization)
    db = open_db()
    items = db.query(Role).order_by(
        Role.name
    ).all()
    result = [
        {
            'id': r.id,
            'name': r.name
        }
        for r in items
    ]
    db.close()
    return result
# TRANSFER
@app.post('/api/transfer/{id}')
async def transfer(
    id: int,
    request: Request
):
    user_data = get_current_user(
        request.headers.get('Authorization')
    )
    check_admin_or_manager(user_data)
    data = await request.json()
    to_id = data.get('toDepartmentId')
    notes = data.get('notes')
    db = open_db()
    employee = db.get(User, id)
    if not employee:
        db.close()
        raise HTTPException(
            status_code=404,
            detail='Employee not found'
        )
    if (
        user_data['role'] == 'Manager'
        and employee.role.name == 'Admin'
    ):
        db.close()
        raise HTTPException(
            status_code=403,
            detail='Managers cannot transfer admins'
        )
    try:
        log = TransferLog(
            employee_id=employee.id,
            admin_id=user_data['user_id'],
            from_department_id=employee.department_id,
            to_department_id=to_id,
            notes=notes,
        )
        db.add(log)
        employee.department_id = to_id
        db.commit()
    except Exception as e:
        db.rollback()
        db.close()
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
    db.close()
    return {'ok': True}
# ALL TRANSFERS
@app.get('/api/transfers')
def list_transfers(
    authorization: str = Header(None)
):
    user_data = get_current_user(
        authorization
    )
    check_admin_or_manager(user_data)
    db = open_db()
    logs = db.query(TransferLog).order_by(
        TransferLog.created_at.desc()
    ).all()
    result = []
    for l in logs:
        result.append({
            'id': l.id,
            'employee': l.employee.username if l.employee else None,
            'admin': l.admin.username if l.admin else None,
            'from': l.from_department.name if l.from_department else None,
            'to': l.to_department.name if l.to_department else None,
            'notes': l.notes,
            'createdAt': l.created_at.isoformat() if l.created_at else None,
        })
    db.close()
    return result
# MY TRANSFERS
@app.get('/api/my-transfers')
def list_my_transfers(
    authorization: str = Header(None)
):
    user_data = get_current_user(
        authorization
    )
    db = open_db()
    logs = db.query(TransferLog).filter_by(
        employee_id=user_data['user_id']
    ).order_by(
        TransferLog.created_at.desc()
    ).all()
    result = []
    for l in logs:
        result.append({
            'id': l.id,
            'admin': l.admin.username if l.admin else None,
            'from': l.from_department.name if l.from_department else None,
            'to': l.to_department.name if l.to_department else None,
            'notes': l.notes,
            'createdAt': l.created_at.isoformat() if l.created_at else None,
        })
    db.close()
    return result
# SEED
def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    for role_name in [
        'Admin',
        'Manager',
        'Employee'
    ]:
        existing = db.query(Role).filter_by(
            name=role_name
        ).first()
        if not existing:
            db.add(Role(name=role_name))
    for dept_name in [
        'Engineering',
        'Sales',
        'HR'
    ]:
        existing = db.query(Department).filter_by(
            name=dept_name
        ).first()
        if not existing:
            db.add(Department(name=dept_name))
    db.commit()
    admin_exists = db.query(User).filter_by(
        username='admin'
    ).first()
    if not admin_exists:
        admin_role = db.query(Role).filter_by(
            name='Admin'
        ).first()
        eng_dept = db.query(Department).filter_by(
            name='Engineering'
        ).first()
        pw_hash = bcrypt.hashpw(
            b'admin123',
            bcrypt.gensalt()
        ).decode()
        admin = User(
            username='admin',
            password_hash=pw_hash,
            role_id=admin_role.id,
            department_id=eng_dept.id,
        )
        db.add(admin)
        db.commit()
        print(
            'Seeded default admin: admin / admin123'
        )
    db.close()
# SOCKET.IO CHAT
@sio.event
async def connect(sid, environ, auth):
    token = auth.get('token') if auth else None
    if not token:
        return False
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except JWTError:
        return False
    user_id = int(payload['user_id'])
    sid_to_user[sid] = user_id
    user_to_sid[user_id] = sid

@sio.event
async def disconnect(sid):
    user_id = sid_to_user.pop(sid, None)
    if user_id:
        user_to_sid.pop(user_id, None)

@sio.event
async def send_message(sid, data):
    user_id = sid_to_user.get(sid)
    if not user_id:
        return
    to_id = data.get('to')
    text = (data.get('text') or '').strip()
    if not to_id or not text:
        return
    try:
        db = open_db()
        msg = Message(
            sender_id=user_id,
            receiver_id=int(to_id),
            text=text
        )
        db.add(msg)
        db.commit()
        db.refresh(msg)
        payload = {
            'id': msg.id,
            'from': user_id,
            'to': int(to_id),
            'text': text,
            'createdAt': msg.created_at.isoformat() if msg.created_at else None
        }
        db.close()
        await sio.emit('receive_message', payload, to=sid)
        recipient_sid = user_to_sid.get(int(to_id))
        if recipient_sid:
            await sio.emit('receive_message', payload, to=recipient_sid)
    except Exception as e:
        print(f'send_message error: {e}')
# GET CHAT HISTORY BETWEEN TWO USERS
@app.get('/api/messages/{other_id}')
def get_messages(
    other_id: int,
    authorization: str = Header(None)
):
    user_data = get_current_user(authorization)
    me = user_data['user_id']
    db = open_db()
    msgs = db.query(Message).filter(
        ((Message.sender_id == me) & (Message.receiver_id == other_id)) |
        ((Message.sender_id == other_id) & (Message.receiver_id == me))
    ).order_by(Message.created_at.asc()).all()
    result = [
        {
            'id': m.id,
            'from': m.sender_id,
            'to': m.receiver_id,
            'text': m.text,
            'createdAt': m.created_at.isoformat() if m.created_at else None
        }
        for m in msgs
    ]
    db.close()
    return result
# GET ALL USERS FOR CHAT SIDEBAR
@app.get('/api/chat-users')
def chat_users(
    authorization: str = Header(None)
):
    user_data = get_current_user(authorization)
    me = user_data['user_id']
    db = open_db()
    users = db.query(User).order_by(User.username).all()
    result = [
        {'id': u.id, 'username': u.username, 'role': u.role.name}
        for u in users if u.id != me
    ]
    db.close()
    return result
# START
seed()
if __name__ == '__main__':
    import uvicorn
    port = int(os.getenv('PORT', '4000'))
    uvicorn.run('app:combined_app', host='0.0.0.0', port=port, reload=True)