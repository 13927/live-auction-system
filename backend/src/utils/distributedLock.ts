import redis from './redis';
import { v4 as uuidv4 } from 'uuid';

export class DistributedLock {
  private lockKey: string;
  private lockValue: string | null = null;
  private ttl: number;

  constructor(lockKey: string, ttl: number = 3000) {
    this.lockKey = lockKey;
    this.ttl = ttl;
  }

  async acquire(): Promise<boolean> {
    const value = uuidv4();
    const result = await redis.set(this.lockKey, value, 'PX', this.ttl, 'NX');
    if (result === 'OK') {
      this.lockValue = value;
      return true;
    }
    return false;
  }

  async release(): Promise<boolean> {
    if (!this.lockValue) return false;
    
    const script = `
      if redis.call('get', KEYS[1]) == ARGV[1] then
        return redis.call('del', KEYS[1])
      else
        return 0
      end
    `;
    
    const result = await redis.eval(script, 1, this.lockKey, this.lockValue);
    this.lockValue = null;
    return result === 1;
  }
}
