import { registerAs } from '@nestjs/config';

export default registerAs('sms', () => ({
  provider: process.env.SMS_PROVIDER || 'africas_talking',
  apiKey: process.env.SMS_API_KEY,
  username: process.env.SMS_USERNAME,
  senderId: process.env.SMS_SENDER_ID || 'BURUMAL',
}));
