import { CoreEngine } from '../../src/core/engine';

describe('CoreEngine', () => {
  let engine: CoreEngine;

  beforeEach(() => {
    engine = new CoreEngine();
    jest.useFakeTimers();
  });

  afterEach(() => {
    engine.stopListener();
    jest.useRealTimers();
  });

  it('should initialize with default RPC URL', () => {
    expect(engine).toBeDefined();
  });

  it('should process transaction successfully', async () => {
    jest.spyOn((engine as any).rpcServer, 'getTransaction').mockResolvedValue({
      status: 'SUCCESS',
    } as any);

    const result = await engine.processTx('test-tx');
    expect(result).toBe(true);
  });

  it('should handle transaction failure', async () => {
    jest.spyOn((engine as any).rpcServer, 'getTransaction').mockResolvedValue({
      status: 'FAILED',
    } as any);

    const result = await engine.processTx('test-tx');
    expect(result).toBe(false);
  });

  it('should handle RPC errors during processTx', async () => {
    jest.spyOn((engine as any).rpcServer, 'getTransaction').mockRejectedValue(new Error('RPC Error'));

    const result = await engine.processTx('test-tx');
    expect(result).toBe(false);
  });

  it('should start and stop the listener', () => {
    const streamSpy = jest.spyOn((engine as any), 'streamStateUpdates').mockResolvedValue(undefined);
    
    engine.startListener();
    expect(streamSpy).toHaveBeenCalled();
    
    engine.stopListener();
  });

  it('should retry on connection error with backoff', async () => {
    const streamSpy = jest.spyOn((engine as any), 'streamStateUpdates')
      .mockRejectedValueOnce(new Error('Connection error'))
      .mockResolvedValueOnce(undefined);
    
    const reconnectionSpy = jest.spyOn((engine as any), 'performReconnection');

    engine.startListener();
    
    // Wait for the first failed attempt and the start of performReconnection
    await Promise.resolve();
    await Promise.resolve();
    
    expect(reconnectionSpy).toHaveBeenCalled();
    
    // Advance timers for backoff
    jest.runOnlyPendingTimers();
    
    // Wait for reconnection to resolve and listen to be called again
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    
    expect(streamSpy).toHaveBeenCalledTimes(2);
  });

  it('should stop after max retries', async () => {
    jest.spyOn((engine as any), 'streamStateUpdates').mockRejectedValue(new Error('Fatal error'));
    const stopSpy = jest.spyOn(engine, 'stopListener');
    
    engine.startListener();

    // Run enough cycles to hit MAX_RETRIES (10)
    for (let i = 0; i < 11; i++) {
      await Promise.resolve(); // streamStateUpdates
      await Promise.resolve(); // catch block
      await Promise.resolve(); // performReconnection promise
      jest.runOnlyPendingTimers(); // backoff timer
      await Promise.resolve(); // performReconnection resolve
      await Promise.resolve(); // recursive listen call
    }

    expect(stopSpy).toHaveBeenCalled();
  });
});
