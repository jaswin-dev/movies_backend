import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {Admin} from './models.js';
import {secret,production} from './config.js';
const options={httpOnly:true,secure:production,sameSite:'strict',path:'/'};
export async function login(req,res){const {email,password}=req.body||{};if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>128)return res.status(400).json({message:'Enter a valid email and password.'});const admin=await Admin.findOne({email:email.trim().toLowerCase()}).select('+passwordHash');if(!admin||!await bcrypt.compare(password,admin.passwordHash))return res.status(401).json({message:'Invalid email or password.'});const token=jwt.sign({sub:String(admin._id)},secret,{expiresIn:'8h',issuer:'cinewave',audience:'admin',algorithm:'HS256'});res.cookie('cinewave_session',token,{...options,maxAge:8*60*60*1000}).json({email:admin.email});}
export function logout(req,res){res.clearCookie('cinewave_session',options).json({message:'Signed out.'});}
export async function requireAdmin(req,res,next){let decoded;try{decoded=jwt.verify(req.cookies.cinewave_session||'',secret,{issuer:'cinewave',audience:'admin',algorithms:['HS256']});}catch{return res.status(401).json({message:'Please sign in.'});}const admin=await Admin.findById(decoded.sub);if(!admin)return res.status(401).json({message:'Please sign in.'});req.admin=admin;next();}
// Custom header blocks cross-origin browser form submissions; no permissive CORS is enabled.
export function requireWriteHeader(req,res,next){if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('X-Cinewave-Request')!=='1')return res.status(403).json({message:'Invalid request.'});next();}
