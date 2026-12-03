import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import {validateConfig} from './config.js';
import {Admin,Movie} from './models.js';
validateConfig();
const email=process.env.ADMIN_EMAIL?.trim().toLowerCase(),password=process.env.ADMIN_PASSWORD;
if(!email||!password||password.length<12||password.startsWith('replace-with'))throw Error('Set ADMIN_EMAIL and a strong ADMIN_PASSWORD (12+ characters) in server/.env');
const movies=[
['The Last Horizon','Sci-Fi',2026,128,8.8,'horizon','A lone pilot follows a mysterious signal beyond the edge of the known universe, where every discovery brings humanity closer to a new beginning.'],
['Midnight Signal','Thriller',2025,104,8.2,'signal','A radio operator uncovers an impossible message from a city that disappeared years ago.'],
['Beyond the Pines','Drama',2024,112,7.9,'pines','Two estranged siblings return to their mountain hometown to confront a long-buried secret.'],
['Neon District','Action',2026,118,8.4,'neon','A courier races across a futuristic city to deliver a package that could change everything.'],
['The Deep Blue','Adventure',2025,96,8.1,'blue','An underwater expedition discovers a hidden world beneath the ocean floor.'],
['Eclipse Rising','Fantasy',2026,121,8.6,'eclipse','A young guardian searches for the source of a celestial eclipse that has frozen time.'],
['Quiet Orbit','Documentary',2025,83,7.7,'orbit','An imagined journey through the silent machinery that keeps satellites in orbit.'],
['Golden Hour','Romance',2024,100,7.8,'golden','Two strangers meet on a train and share a day that changes the direction of their lives.'],
['The Hollow','Horror',2025,93,7.6,'hollow','A photographer returns to an abandoned village where the shadows seem to move.'],
['Paper Kingdom','Animation',2026,88,8.3,'paper','A tiny paper adventurer discovers a world hidden between the pages of a book.'],
['The Missing Hour','Mystery',2025,107,8.0,'missing','A detective investigates a town where everyone has forgotten the same hour.'],
['Second Take','Comedy',2024,95,7.5,'second','A struggling filmmaker tries to shoot a masterpiece with a very unlikely crew.']];
try{await mongoose.connect(process.env.MONGODB_URI);await Admin.updateOne({email},{$setOnInsert:{email,passwordHash:await bcrypt.hash(password,12)}},{upsert:true});for(const [i,[title,genre,year,duration,rating,art,description]] of movies.entries()){await Movie.updateOne({title},{$setOnInsert:{title,genre,year,duration,rating,description,poster:`/art/${art}.svg`,video:i===0?'/art/demo.mp4':'',featured:i===0,published:true,createdAt:new Date(Date.now()-i*60000)}},{upsert:true,timestamps:false});}console.log('Admin and fictional movie catalog ready. Existing admin passwords and movies were not overwritten.');}finally{await mongoose.disconnect();}
