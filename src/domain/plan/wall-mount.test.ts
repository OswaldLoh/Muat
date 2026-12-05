import { describe, expect, it } from 'vitest'
import { checkFit } from '../fit-check/fit-check'
import { dimensions } from '../shared/dimensions'
import { item, roomWithDoor } from '@/test/fixtures'
import { addFurniture, moveFurniture, resizeFurniture, rotateFurniture, setFurniturePlacement } from './plan-operations'
import { defaultMountElevation, findWallSpot, poseOnWall } from './wall-mount'

const clock = (id = 'clock') => item(id, { at: { x: 200, y: 100 }, dims: dimensions(30, 4, 30), placement: 'wall', mountKind: 'clock', elevation: 165 })

describe('defaultMountElevation', () => {
  it('centres the item on the preset height', () => {
    expect(defaultMountElevation('clock', 30)).toBe(165)
    expect(defaultMountElevation('shelf', 100)).toBe(80)
  })
  it('keeps tall items inside the wall', () => {
    expect(defaultMountElevation('clock', 300, 270)).toBe(0)
    expect(defaultMountElevation('light', 100, 200)).toBe(100)
  })
})

describe('poseOnWall', () => {
  const room = roomWithDoor()
  const dims = dimensions(30, 4, 30)
  it('hangs flush on the top wall facing into the room', () => {
    const pose = poseOnWall(room, dims, { x: 200, y: 80 })!
    expect(pose.wallId).toBe('w0')
    expect(pose.position).toEqual({ x: 200, y: 7 }) // wall face at y=5, half depth 2
    expect(pose.rotationDeg).toBe(0)
  })
  it('turns to face the room on other walls', () => {
    const right = poseOnWall(room, dims, { x: 350, y: 150 })!
    expect(right.wallId).toBe('w1')
    expect(right.position.x).toBe(393)
    const bottom = poseOnWall(room, dims, { x: 200, y: 250 })!
    expect(bottom.position.y).toBe(293)
    expect(bottom.rotationDeg).toBe(180)
    expect(right.rotationDeg).toBe(90)
    expect(poseOnWall(room, dims, { x: 50, y: 150 })!.rotationDeg).toBe(270)
  })
  it('stays inside the wall length', () => {
    expect(poseOnWall(room, dims, { x: 8, y: 3 })!.position.x).toBe(20)
  })
  it('returns null without walls', () => {
    expect(poseOnWall({ ...room, walls: [] }, dims, { x: 0, y: 0 })).toBeNull()
  })
})

describe('findWallSpot', () => {
  it('avoids a door when the item would hang over it', () => {
    const room = roomWithDoor()
    const tall = dimensions(500 - 100, 4, 100) // too wide for any wall: falls back to the middle of the longest
    expect(findWallSpot(room, tall, 50)).not.toBeNull()
    const pose = findWallSpot(room, dimensions(60, 4, 100), 50)!
    expect(pose.wallId).toBeDefined()
  })
  it('moves past an occupied spot', () => {
    let room = roomWithDoor()
    const first = findWallSpot(room, dimensions(30, 4, 30), 165)!
    room = addFurniture(room, { ...clock('a'), position: first.position, rotationDeg: first.rotationDeg })
    const second = findWallSpot(room, dimensions(30, 4, 30), 165)!
    expect(second.position).not.toEqual(first.position)
  })
})

describe('wall items in plan operations', () => {
  it('moves along walls and jumps to another wall, staying flush', () => {
    let room = addFurniture(roomWithDoor(), clock())
    room = moveFurniture(room, 'clock', { x: 300, y: 40 })
    const moved = room.furniture[0]
    expect(moved.position).toEqual({ x: 300, y: 7 })
    room = moveFurniture(room, 'clock', { x: 380, y: 150 })
    expect(room.furniture[0].position.x).toBe(393)
    expect(room.furniture[0].rotationDeg).toBe(90)
  })
  it('refuses to rotate wall items', () => {
    const room = addFurniture(roomWithDoor(), clock())
    expect(() => rotateFurniture(room, 'clock', 45)).toThrow()
  })
  it('stays flush when resized deeper', () => {
    let room = addFurniture(roomWithDoor(), { ...clock(), position: { x: 200, y: 7 } })
    room = resizeFurniture(room, 'clock', dimensions(30, 10, 30))
    expect(room.furniture[0].position.y).toBe(10)
  })
  it('switches between floor and wall', () => {
    let room = addFurniture(roomWithDoor(), item('mirror', { at: { x: 200, y: 150 }, dims: dimensions(60, 4, 120) }))
    room = setFurniturePlacement(room, 'mirror', 'wall', { kind: 'mirror' })
    const hung = room.furniture[0]
    expect(hung.placement).toBe('wall')
    expect(hung.elevation).toBe(90)
    room = setFurniturePlacement(room, 'mirror', 'floor')
    expect(room.furniture[0].elevation).toBe(0)
    expect(room.furniture[0].placement).toBe('floor')
  })
})

describe('fit check for wall items', () => {
  it('does not flag a flush item against its wall', () => {
    const room = addFurniture(roomWithDoor(), { ...clock(), position: { x: 300, y: 7 } })
    expect(checkFit(room).issues.filter(i => i.furnitureIds.includes('clock'))).toEqual([])
  })
  it('flags an item hung over a door', () => {
    const room = addFurniture(roomWithDoor(), { ...clock(), dims: dimensions(30, 4, 30), elevation: 100, position: { x: 90, y: 7 } })
    const issues = checkFit(room).issues.filter(i => i.rule === 'mount')
    expect(issues).toHaveLength(1)
    expect(issues[0].severity).toBe('doesnt-fit')
  })
  it('allows an item hung above a door', () => {
    const room = addFurniture(roomWithDoor(), { ...clock(), elevation: 225, position: { x: 90, y: 7 } })
    expect(checkFit(room).issues.filter(i => i.rule === 'mount')).toEqual([])
  })
})
