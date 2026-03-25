from pydantic import BaseModel, EmailStr
from typing import List, Optional

class JudgeRequest(BaseModel):
    code: str
    time_spent: int = 0

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    level_id: int              
    message: str               
    code: str                  
    error_message: str         
    history: List[ChatMessage] 

class RunRequest(BaseModel):
    code: str
    custom_input: str

class ScaffoldRequest(BaseModel):
    level_id: int
    code: str
    error_message: str

class LintRequest(BaseModel):
    code: str

class AIDetectRequest(BaseModel):
    code: str
    lang: str = "c"

class RegisterRequest(BaseModel):
    username: Optional[str] = None
    account: Optional[str] = None
    email: Optional[str] = None
    password: str

class LoginRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    account: Optional[str] = None
    password: str

class EmailRequest(BaseModel):
    email: EmailStr

class VerifyCodeRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str