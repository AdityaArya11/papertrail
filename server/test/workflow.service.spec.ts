import { BadRequestError } from '../src/common/errors';
import { WorkflowService } from '../src/workflow/workflow.service';

describe('WorkflowService', () => {
  const workflow = new WorkflowService();

  it('advances strictly one stage along RECEIVED -> DOCS_CHECKED -> SUBMITTED -> ISSUED -> DELIVERED', () => {
    expect(workflow.resolveAdvanceTransition({ stage: 'RECEIVED', heldFrom: null })).toEqual({
      eventType: 'STAGE_ADVANCED',
      fromStage: 'RECEIVED',
      toStage: 'DOCS_CHECKED',
      heldFrom: null,
      holdReason: null,
      eventReason: null,
    });

    expect(
      workflow.resolveAdvanceTransition({ stage: 'DOCS_CHECKED', heldFrom: null }).toStage,
    ).toBe('SUBMITTED');
    expect(workflow.resolveAdvanceTransition({ stage: 'SUBMITTED', heldFrom: null }).toStage).toBe(
      'ISSUED',
    );
    expect(workflow.resolveAdvanceTransition({ stage: 'ISSUED', heldFrom: null }).toStage).toBe(
      'DELIVERED',
    );
  });

  it('rejects advancing DELIVERED or ON_HOLD orders', () => {
    expect(() => workflow.resolveAdvanceTransition({ stage: 'DELIVERED', heldFrom: null })).toThrow(
      BadRequestError,
    );
    expect(() =>
      workflow.resolveAdvanceTransition({ stage: 'ON_HOLD', heldFrom: 'RECEIVED' }),
    ).toThrow(BadRequestError);
  });

  it('places active orders ON_HOLD, preserves heldFrom, and trims reason', () => {
    expect(
      workflow.resolveHoldTransition({ stage: 'DOCS_CHECKED', heldFrom: null }, '  Missing scan  '),
    ).toEqual({
      eventType: 'ORDER_PUT_ON_HOLD',
      fromStage: 'DOCS_CHECKED',
      toStage: 'ON_HOLD',
      heldFrom: 'DOCS_CHECKED',
      holdReason: 'Missing scan',
      eventReason: 'Missing scan',
    });
  });

  it('rejects holding DELIVERED, already ON_HOLD, or blank reasons', () => {
    expect(() =>
      workflow.resolveHoldTransition({ stage: 'DELIVERED', heldFrom: null }, 'Too late'),
    ).toThrow(BadRequestError);
    expect(() =>
      workflow.resolveHoldTransition({ stage: 'ON_HOLD', heldFrom: 'RECEIVED' }, 'Again'),
    ).toThrow(BadRequestError);
    expect(() =>
      workflow.resolveHoldTransition({ stage: 'RECEIVED', heldFrom: null }, '   '),
    ).toThrow(BadRequestError);
  });

  it('resumes ON_HOLD orders to heldFrom and clears heldFrom and holdReason', () => {
    expect(workflow.resolveResumeTransition({ stage: 'ON_HOLD', heldFrom: 'SUBMITTED' })).toEqual({
      eventType: 'ORDER_RESUMED',
      fromStage: 'ON_HOLD',
      toStage: 'SUBMITTED',
      heldFrom: null,
      holdReason: null,
      eventReason: null,
    });
  });

  it('rejects resuming non-ON_HOLD orders or invalid heldFrom states', () => {
    expect(() => workflow.resolveResumeTransition({ stage: 'RECEIVED', heldFrom: null })).toThrow(
      BadRequestError,
    );
    expect(() => workflow.resolveResumeTransition({ stage: 'ON_HOLD', heldFrom: null })).toThrow(
      BadRequestError,
    );
    expect(() =>
      workflow.resolveResumeTransition({ stage: 'ON_HOLD', heldFrom: 'ON_HOLD' }),
    ).toThrow(BadRequestError);
  });

  it('exposes accurate allowed actions per stage', () => {
    expect(workflow.getAllowedActions('RECEIVED')).toEqual({
      canAdvance: true,
      nextStage: 'DOCS_CHECKED',
      canHold: true,
      canResume: false,
    });
    expect(workflow.getAllowedActions('ON_HOLD')).toEqual({
      canAdvance: false,
      nextStage: null,
      canHold: false,
      canResume: true,
    });
    expect(workflow.getAllowedActions('DELIVERED')).toEqual({
      canAdvance: false,
      nextStage: null,
      canHold: false,
      canResume: false,
    });
  });
});
