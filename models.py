import os
from xmlrpc import server
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, ForeignKey, func
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from dotenv import load_dotenv
from urllib.parse import quote_plus
load_dotenv()
DB_USER = os.getenv('DB_USER', 'root')
DB_PASS = os.getenv('DB_PASS', 'Rohin@123')
DB_HOST = os.getenv('DB_HOST', 'localhost')
DB_PORT = os.getenv('DB_PORT', '3307')
DB_NAME = os.getenv('DB_NAME', 'orgmanager')
DATABASE_URL = f'mysql+pymysql://{DB_USER}:{quote_plus(DB_PASS)}@{DB_HOST}:{DB_PORT}/{DB_NAME}'
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
Base = declarative_base()
#------------------------------ Creating Tables ------------------#
#ROLES#
class Role(Base):
    __tablename__ = 'roles'
    id = Column(Integer, primary_key = True)
    name = Column(String(50), unique=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now())

#DEPARTMENTS#
class Department(Base):
    __tablename__= 'department'
    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now())

#Users#
class User(Base):
    __tablename__='users'
    id = Column(Integer,primary_key=True)
    username = Column(String(80), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role_id = Column(Integer, ForeignKey('roles.id'), nullable=False)
    department_id = Column(Integer, ForeignKey('department.id'), nullable=False)
    created_at = Column(DateTime, server_default=func.now())
    role = relationship('Role')
    department = relationship('Department')

#TransferLog#
class TransferLog(Base):
    __tablename__ = 'transfer_logs'
    id = Column(Integer, primary_key = True)
    employee_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    admin_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    from_department_id = Column(Integer, ForeignKey('department.id'), nullable=False)
    to_department_id = Column(Integer, ForeignKey('department.id'), nullable=False)
    notes = Column(Text)
    created_at = Column(DateTime, server_default=func.now())
    employee = relationship('User', foreign_keys=[employee_id])
    admin = relationship('User', foreign_keys=[admin_id])
    from_department = relationship('Department', foreign_keys=[from_department_id])
    to_department = relationship('Department', foreign_keys=[to_department_id])

#Messages
class Message(Base):
    __tablename__ = 'messages'
    id = Column(Integer, primary_key=True)
    sender_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    receiver_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    text = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
    sender = relationship('User', foreign_keys=[sender_id])
    receiver = relationship('User', foreign_keys=[receiver_id])
