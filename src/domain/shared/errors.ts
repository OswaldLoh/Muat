/** Base class for every rule violation raised by the domain. */
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

/** Input breaks a domain invariant (bad size, opening outside its wall, ...). */
export class ValidationError extends DomainError {}

/** A referenced entity does not exist. */
export class NotFoundError extends DomainError {}

/** The operation is not allowed in the entity's current state (locked item, finished job, ...). */
export class InvalidStateError extends DomainError {}
