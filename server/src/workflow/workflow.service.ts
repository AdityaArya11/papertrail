import {
  ACTIVE_ORDER_STAGES,
  type ActiveOrderStage,
  type AllowedOrderActions,
  type OrderEventType,
  type OrderStage,
} from '@papertrail/shared';
import { BadRequestError } from '../common/errors';

export interface OrderWorkflowState {
  stage: OrderStage;
  heldFrom: OrderStage | null;
}

export interface WorkflowTransitionResult {
  eventType: OrderEventType;
  fromStage: OrderStage;
  toStage: OrderStage;
  heldFrom: OrderStage | null;
  holdReason: string | null;
  eventReason: string | null;
}

export class WorkflowService {
  getNextStage(stage: OrderStage): ActiveOrderStage | null {
    if (stage === 'ON_HOLD' || stage === 'DELIVERED') {
      return null;
    }
    const currentIndex = ACTIVE_ORDER_STAGES.indexOf(stage);
    if (currentIndex === -1 || currentIndex >= ACTIVE_ORDER_STAGES.length - 1) {
      return null;
    }
    return ACTIVE_ORDER_STAGES[currentIndex + 1] ?? null;
  }

  getAllowedActions(stage: OrderStage): AllowedOrderActions {
    const nextStage = this.getNextStage(stage);
    return {
      canAdvance: nextStage !== null,
      nextStage,
      canHold: stage !== 'DELIVERED' && stage !== 'ON_HOLD',
      canResume: stage === 'ON_HOLD',
    };
  }

  resolveAdvanceTransition(state: OrderWorkflowState): WorkflowTransitionResult {
    if (state.stage === 'ON_HOLD') {
      throw new BadRequestError('Cannot advance an order while ON_HOLD. Resume the order first.');
    }
    if (state.stage === 'DELIVERED') {
      throw new BadRequestError('DELIVERED orders cannot progress further.');
    }

    const nextStage = this.getNextStage(state.stage);
    if (!nextStage) {
      throw new BadRequestError(`No valid next stage from ${state.stage}.`);
    }

    return {
      eventType: 'STAGE_ADVANCED',
      fromStage: state.stage,
      toStage: nextStage,
      heldFrom: null,
      holdReason: null,
      eventReason: null,
    };
  }

  resolveHoldTransition(state: OrderWorkflowState, rawReason: string): WorkflowTransitionResult {
    if (state.stage === 'DELIVERED') {
      throw new BadRequestError('DELIVERED orders cannot be placed ON_HOLD.');
    }
    if (state.stage === 'ON_HOLD') {
      throw new BadRequestError('Order is already ON_HOLD.');
    }

    const trimmedReason = rawReason.trim();
    if (trimmedReason.length === 0) {
      throw new BadRequestError('A non-empty hold reason is required.');
    }

    return {
      eventType: 'ORDER_PUT_ON_HOLD',
      fromStage: state.stage,
      toStage: 'ON_HOLD',
      heldFrom: state.stage,
      holdReason: trimmedReason,
      eventReason: trimmedReason,
    };
  }

  resolveResumeTransition(state: OrderWorkflowState): WorkflowTransitionResult {
    if (state.stage !== 'ON_HOLD') {
      throw new BadRequestError('Only ON_HOLD orders can be resumed.');
    }
    if (!state.heldFrom || state.heldFrom === 'ON_HOLD') {
      throw new BadRequestError('Order is missing a valid heldFrom stage and cannot resume.');
    }

    return {
      eventType: 'ORDER_RESUMED',
      fromStage: 'ON_HOLD',
      toStage: state.heldFrom,
      heldFrom: null,
      holdReason: null,
      eventReason: null,
    };
  }
}
