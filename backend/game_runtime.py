"""Bounded interpreter for the teaching game's deliberately small Python subset.

This module never calls eval(), exec(), compile(), subprocess, filesystem, or
network APIs. It walks Python's AST and interprets only literals, arithmetic,
conditions, bounded loops, small lists, user-defined functions, and a fixed
set of world-action commands. Student source is never handed to CPython's
execution engine. Limits: 12 KB source, 8,000 statements, 500 loop passes,
50 nested function calls, and range() up to 500.
"""
from __future__ import annotations
import ast
from typing import Any

class GameCodeError(Exception):
    def __init__(self, line: int | None, message: str):
        self.line=line; self.message=message
        super().__init__(message)
class _Break(Exception): pass
class _Continue(Exception): pass
class _Return(Exception):
    def __init__(self,value:Any=None): self.value=value


def _world(mission_id:str)->dict[str,Any]:
    def blank(w=7,h=5):
        return {"w":w,"h":h,"robot":{"x":0,"y":2,"dir":0},"walls":[],"enemies":[],"items":[],"door":None,"pylons":[],"goal":{"x":w-1,"y":2},"energy":0,"inventory":[]}
    if mission_id=="m1":
        w=blank(6,5); w["walls"]=[{"x":3,"y":0},{"x":3,"y":1},{"x":3,"y":3},{"x":3,"y":4}]; return w
    if mission_id=="m2":
        w=blank(6,5); w["door"]={"x":4,"y":2,"open":False,"reqEnergy":10}; w["goal"]={"x":5,"y":2}; return w
    if mission_id=="m3":
        w=blank(7,5); w["items"]=[{"x":2,"y":2,"name":"energy cell","energy":3},{"x":3,"y":2,"name":"energy cell","energy":3}]; w["door"]={"x":5,"y":2,"open":False,"reqEnergy":5}; w["goal"]={"x":6,"y":2}; return w
    if mission_id=="m4":
        w=blank(7,3); w["robot"]={"x":1,"y":1,"dir":0}; w["goal"]={"x":6,"y":1}; w["enemies"]=[{"x":2,"y":1},{"x":3,"y":1},{"x":4,"y":1}]; return w
    if mission_id=="m5":
        w=blank(7,5); w["items"]=[{"x":1,"y":2,"name":"laser"},{"x":2,"y":2,"name":"ice"},{"x":3,"y":2,"name":"fire"}]; w["door"]={"x":5,"y":2,"open":False,"reqItems":["laser","ice","fire"]}; w["goal"]={"x":6,"y":2}; return w
    if mission_id=="m6":
        w=blank(7,5); w["pylons"]=[{"x":1,"y":2,"powered":False},{"x":2,"y":2,"powered":False},{"x":3,"y":2,"powered":False}]; w["door"]={"x":5,"y":2,"open":False,"reqPowered":True}; w["goal"]={"x":6,"y":2}; return w
    if mission_id=="m7":
        w=blank(5,3); w["robot"]={"x":0,"y":1,"dir":0}; w["door"]={"x":3,"y":1,"open":False,"reqEnergy":10}; w["goal"]={"x":4,"y":1}; return w
    if mission_id=="m8":
        w=blank(7,5); w["enemies"]=[{"x":2,"y":2},{"x":3,"y":2}]; w["items"]=[{"x":2,"y":2,"name":"energy cell","energy":3},{"x":3,"y":2,"name":"energy cell","energy":3}]; w["door"]={"x":5,"y":2,"open":False,"reqEnergy":6}; w["goal"]={"x":6,"y":2}; return w
    raise GameCodeError(1,"Unknown mission.")

class _Runtime:
    def __init__(self, world:dict[str,Any]):
        self.world=world; self.scopes=[{"energy":0}]; self.functions={}; self.steps=0; self.call_depth=0; self.logs=[]
        self.directions=[(1,0),(0,1),(-1,0),(0,-1)]
        self.api={
            "forward":self.forward,"backward":self.backward,"left":self.left,"right":self.right,
            "attack":self.attack,"defend":self.defend,"collect":self.collect,
            "open_door":self.open_door,"open_gate":self.open_door,"charge":self.charge,
            "scan":self.scan,"wait":self.wait,"say":self.say,"use":self.use,"print":self.print,
        }
    def fail(self,node:ast.AST|None,message:str): raise GameCodeError(getattr(node,"lineno",None),message)
    def get(self,name:str,node:ast.AST):
        for scope in reversed(self.scopes):
            if name in scope:return scope[name]
        self.fail(node,f"Name '{name}' is not defined. BYTE has no memory of it.")
    def set_existing(self,name:str,value:Any):
        for scope in reversed(self.scopes):
            if name in scope: scope[name]=value; return
        self.scopes[-1][name]=value
    def step(self,node:ast.AST):
        self.steps+=1
        if self.steps>8000:self.fail(node,"Program step limit reached. BYTE is dizzy. Add a way out.")
    def eval(self,node:ast.AST)->Any:
        if isinstance(node,ast.Constant):
            if isinstance(node.value,(int,float,str,bool,type(None))):return node.value
            self.fail(node,"That literal type is not available in this world.")
        if isinstance(node,ast.Name):return self.get(node.id,node)
        if isinstance(node,ast.List):return [self.eval(x) for x in node.elts]
        if isinstance(node,ast.UnaryOp):
            value=self.eval(node.operand)
            if isinstance(node.op,ast.Not):return not value
            if isinstance(node.op,ast.USub):return -value
            if isinstance(node.op,ast.UAdd):return +value
        if isinstance(node,ast.BinOp):
            left,right=self.eval(node.left),self.eval(node.right)
            try:
                if isinstance(node.op,ast.Add):return left+right
                if isinstance(node.op,ast.Sub):return left-right
                if isinstance(node.op,ast.Mult):return left*right
                if isinstance(node.op,ast.Div):
                    if right==0:self.fail(node,"Division by zero. BYTE's calculator melted.")
                    return left/right
                if isinstance(node.op,ast.FloorDiv):
                    if right==0:self.fail(node,"Division by zero. BYTE's calculator melted.")
                    return left//right
                if isinstance(node.op,ast.Mod):return left%right
                if isinstance(node.op,ast.Pow):
                    if not isinstance(right,(int,float)) or abs(right)>12:self.fail(node,"Power limit exceeded.")
                    return left**right
            except (TypeError,ValueError,OverflowError) as ex:self.fail(node,f"That operation does not work here: {ex}")
        if isinstance(node,ast.BoolOp):
            if isinstance(node.op,ast.And):
                result=True
                for value in node.values:
                    result=self.eval(value)
                    if not result:return result
                return result
            if isinstance(node.op,ast.Or):
                result=False
                for value in node.values:
                    result=self.eval(value)
                    if result:return result
                return result
        if isinstance(node,ast.Compare):
            left=self.eval(node.left)
            for op,comp in zip(node.ops,node.comparators):
                right=self.eval(comp)
                try:
                    if isinstance(op,ast.Eq):ok=left==right
                    elif isinstance(op,ast.NotEq):ok=left!=right
                    elif isinstance(op,ast.Lt):ok=left<right
                    elif isinstance(op,ast.LtE):ok=left<=right
                    elif isinstance(op,ast.Gt):ok=left>right
                    elif isinstance(op,ast.GtE):ok=left>=right
                    else:self.fail(node,"That comparison is not allowed.")
                except TypeError:self.fail(node,"Those values cannot be compared.")
                if not ok:return False
                left=right
            return True
        if isinstance(node,ast.Subscript):
            obj,index=self.eval(node.value),self.eval(node.slice)
            if not isinstance(obj,(list,str)) or not isinstance(index,int):self.fail(node,"Use a whole number to select a list item.")
            try:return obj[index]
            except IndexError:self.fail(node,"Index out of range. That slot is empty.")
        if isinstance(node,ast.Call):return self.call(node)
        self.fail(node,f"This expression is not supported: {type(node).__name__}.")
    def call(self,node:ast.Call)->Any:
        if node.keywords:self.fail(node,"Named arguments are not available in this mission.")
        args=[self.eval(a) for a in node.args]
        if isinstance(node.func,ast.Name):
            name=node.func.id
            if name=="range":
                if not args or len(args)>3 or any(not isinstance(x,int) for x in args):self.fail(node,"range() needs one to three whole-number limits.")
                vals=list(range(*args))
                if len(vals)>500:self.fail(node,"range() is capped at 500. BYTE cannot run an endless mission.")
                return vals
            if name=="len":
                if len(args)!=1 or not isinstance(args[0],(list,str)):self.fail(node,"len() needs one list or string.")
                return len(args[0])
            if name=="abs":return abs(args[0])
            if name=="min":return min(args)
            if name=="max":return max(args)
            if name=="int":return int(args[0])
            if name=="str":return str(args[0])
            if name in self.api:return self.api[name](*args)
            if name in self.functions:
                params,body=self.functions[name]
                if len(args)!=len(params):self.fail(node,f"{name}() expected {len(params)} argument(s).")
                self.call_depth+=1
                if self.call_depth>50:self.fail(node,"Function recursion limit reached. BYTE needs a way out.")
                self.scopes.append(dict(zip(params,args)))
                try:
                    self.block(body)
                except _Return as result:return result.value
                finally:
                    self.scopes.pop();self.call_depth-=1
                return None
            self.fail(node,f"Unknown command '{name}()'. BYTE doesn't know that move.")
        if isinstance(node.func,ast.Attribute):
            obj=self.eval(node.func.value); name=node.func.attr
            if not isinstance(obj,list) or name not in {"append","extend","pop","remove"}:self.fail(node,f"Method '.{name}()' is not available.")
            if name=="append":
                if len(args)!=1:self.fail(node,"append() takes one item.")
                obj.append(args[0]);return None
            if name=="extend":
                if len(args)!=1 or not isinstance(args[0],list):self.fail(node,"extend() needs one list.")
                if len(obj)+len(args[0])>500:self.fail(node,"List size limit reached.")
                obj.extend(args[0]);return None
            if name=="pop":
                if len(args)>1:self.fail(node,"pop() takes zero or one index.")
                try:return obj.pop(args[0] if args else -1)
                except (IndexError,TypeError):self.fail(node,"That list slot is empty.")
            if name=="remove":
                if len(args)!=1:self.fail(node,"remove() takes one item.")
                try:obj.remove(args[0])
                except ValueError:self.fail(node,"That item is not in the list.")
                return None
        self.fail(node,"That is not callable.")
    def block(self,nodes:list[ast.stmt]):
        for node in nodes:
            self.step(node)
            if isinstance(node,ast.Assign):
                if len(node.targets)!=1 or not isinstance(node.targets[0],ast.Name):self.fail(node,"Assign a value to one variable name.")
                self.scopes[-1][node.targets[0].id]=self.eval(node.value)
            elif isinstance(node,ast.AugAssign):
                if not isinstance(node.target,ast.Name):self.fail(node,"Update a variable name, not an object.")
                old=self.get(node.target.id,node);value=self.eval(node.value)
                if isinstance(node.op,ast.Add):new=old+value
                elif isinstance(node.op,ast.Sub):new=old-value
                elif isinstance(node.op,ast.Mult):new=old*value
                elif isinstance(node.op,ast.Div):
                    if value==0:self.fail(node,"Division by zero.")
                    new=old/value
                elif isinstance(node.op,ast.Mod):new=old%value
                else:self.fail(node,"That update operator is not supported.")
                self.scopes[-1][node.target.id]=new
            elif isinstance(node,ast.Expr):self.eval(node.value)
            elif isinstance(node,ast.If):
                branch=node.body if self.eval(node.test) else node.orelse
                self.block(branch)
            elif isinstance(node,ast.For):
                if not isinstance(node.target,ast.Name):self.fail(node,"Loop through one variable at a time.")
                sequence=self.eval(node.iter)
                if not isinstance(sequence,(list,str)):self.fail(node,"for needs a list or range().")
                if len(sequence)>500:self.fail(node,"Loop limit reached.")
                for value in sequence:
                    self.scopes[-1][node.target.id]=value
                    try:self.block(node.body)
                    except _Break:break
                    except _Continue:continue
            elif isinstance(node,ast.While):
                count=0
                while self.eval(node.test):
                    count+=1
                    if count>500:self.fail(node,"while loop never ends. BYTE is dizzy.")
                    try:self.block(node.body)
                    except _Break:break
                    except _Continue:continue
            elif isinstance(node,ast.FunctionDef):
                if node.decorator_list or node.returns or any(arg.annotation for arg in node.args.args):self.fail(node,"Decorators and annotations are not available.")
                if node.args.vararg or node.args.kwarg or node.args.kwonlyargs or node.args.defaults:self.fail(node,"Use simple positional function arguments.")
                self.functions[node.name]=([arg.arg for arg in node.args.args],node.body)
            elif isinstance(node,ast.Return):raise _Return(self.eval(node.value) if node.value else None)
            elif isinstance(node,ast.Break):raise _Break()
            elif isinstance(node,ast.Continue):raise _Continue()
            elif isinstance(node,ast.Pass):pass
            else:self.fail(node,f"This statement is not supported: {type(node).__name__}.")

    # Controlled game-world API. These closures are the only side effects.
    def front(self):
        x,y=self.world["robot"]["x"],self.world["robot"]["y"];dx,dy=self.directions[self.world["robot"]["dir"]];return x+dx,y+dy
    def blocked(self,x,y):
        w=self.world;d=w["door"]
        return x<0 or y<0 or x>=w["w"] or y>=w["h"] or any(p["x"]==x and p["y"]==y for p in w["walls"]) or bool(d and not d["open"] and d["x"]==x and d["y"]==y) or any(e["x"]==x and e["y"]==y for e in w["enemies"])
    def move(self,dx,dy):
        x,y=self.world["robot"]["x"]+dx,self.world["robot"]["y"]+dy
        if self.blocked(x,y):self.logs.append("BYTE: Blocked! Something is in the way.");return
        self.world["robot"]["x"],self.world["robot"]["y"]=x,y
    def forward(self):
        dx,dy=self.directions[self.world["robot"]["dir"]];self.move(dx,dy)
    def backward(self):
        dx,dy=self.directions[(self.world["robot"]["dir"]+2)%4];self.move(dx,dy)
    def left(self):self.world["robot"]["dir"]=(self.world["robot"]["dir"]+3)%4
    def right(self):self.world["robot"]["dir"]=(self.world["robot"]["dir"]+1)%4
    def attack(self):
        x,y=self.front();i=next((i for i,e in enumerate(self.world["enemies"]) if e["x"]==x and e["y"]==y),None)
        if i is None:self.logs.append("Attack missed — nothing in front of BYTE.")
        else:self.world["enemies"].pop(i);self.logs.append("SENTINEL DOWN. Threat neutralized.")
    def defend(self):self.logs.append("BYTE: Shield up. Nothing happened. Yet.")
    def collect(self):
        x,y=self.world["robot"]["x"],self.world["robot"]["y"];fx,fy=self.front()
        i=next((i for i,item in enumerate(self.world["items"]) if item["x"]==x and item["y"]==y),None)
        if i is None:i=next((i for i,item in enumerate(self.world["items"]) if item["x"]==fx and item["y"]==fy),None)
        if i is None:self.logs.append("Nothing to collect here.");return
        item=self.world["items"].pop(i);name=item["name"];self.world["inventory"].append(name)
        energy=item.get("energy",0)
        if energy:
            self.world["energy"]+=energy
            for scope in reversed(self.scopes):
                if isinstance(scope.get("energy"), (int,float)):
                    scope["energy"]+=energy;break
        for list_name in ("weapons","inventory","items"):
            for scope in reversed(self.scopes):
                if isinstance(scope.get(list_name),list):scope[list_name].append(name);break
        self.logs.append(f"Collected: {name}"+(f" (+{energy} energy)" if energy else ""))
    def open_door(self):
        door=self.world["door"]
        if not door:self.logs.append("No door detected.");return
        if door["open"]:return
        energy=self.world["energy"]
        for scope in reversed(self.scopes):
            if isinstance(scope.get("energy"),(int,float)):energy=scope["energy"];break
        if door.get("reqEnergy") is not None and energy<door["reqEnergy"]:self.logs.append(f"ACCESS DENIED — energy {energy}/{door['reqEnergy']}.");return
        if door.get("reqItems") and any(item not in self.world["inventory"] for item in door["reqItems"]):self.logs.append("ACCESS DENIED — required items missing.");return
        if door.get("reqPowered") and any(not p["powered"] for p in self.world["pylons"]):self.logs.append("ACCESS DENIED — pylons offline.");return
        door["open"]=True;self.world["energy"]=energy;self.logs.append("GATE OPEN. Come on, BYTE.")
    def charge(self):
        x,y=self.front();rx,ry=self.world["robot"]["x"],self.world["robot"]["y"]
        p=next((p for p in self.world["pylons"] if p["x"]==x and p["y"]==y),None)
        if p is None:p=next((p for p in self.world["pylons"] if p["x"]==rx and p["y"]==ry),None)
        if not p:self.logs.append("No pylon here to charge.");return
        p["powered"]=True;self.logs.append("PYLON ONLINE. The Machine hums.")
    def scan(self):
        x,y=self.front();parts=[]
        if any(e["x"]==x and e["y"]==y for e in self.world["enemies"]):parts.append("sentinel ahead")
        if any(i["x"]==x and i["y"]==y for i in self.world["items"]):parts.append("item ahead")
        if self.world["goal"]=={"x":x,"y":y}:parts.append("EXIT ahead")
        msg="Scan: "+(", ".join(parts) if parts else "clear ahead")+".";self.logs.append(msg);return msg
    def wait(self):self.logs.append("BYTE waits. The system holds its breath.")
    def say(self,*args):self.logs.append("BYTE: "+(" ".join(map(str,args)) if args else "..."))
    def use(self,item):self.logs.append("Used: "+str(item) if item in self.world["inventory"] else "You don't have that item.")
    def print(self,*args):self.logs.append(" ".join("None" if v is None else str(v) for v in args))


def _goal(mission_id:str,w:dict[str,Any])->tuple[bool,str]:
    r,g=w["robot"],w["goal"];at=(r["x"],r["y"])==(g["x"],g["y"]);door=w["door"]
    if mission_id=="m1":return at,("BYTE reached the exit." if at else "BYTE hasn't reached the exit cell yet.")
    if mission_id in {"m2","m3","m5","m7"}:
        ok=at and bool(door and door["open"])
        return ok,("Protocol restored. BYTE reached the exit." if ok else ("The gate is still locked." if not door or not door["open"] else "BYTE hasn't reached the exit yet."))
    if mission_id=="m4":
        ok=at and not w["enemies"]
        return ok,("Sentinels cleared. Exit reached." if ok else (f"Sentinels still active: {len(w['enemies'])}." if w["enemies"] else "BYTE hasn't reached the exit yet."))
    if mission_id=="m6":
        ok=at and bool(door and door["open"]) and all(p["powered"] for p in w["pylons"])
        return ok,("All pylons powered. Exit reached." if ok else "Power each pylon, open the core door, and reach the exit.")
    if mission_id=="m8":
        ok=at and not w["enemies"] and bool(door and door["open"])
        return ok,("NULL core reached." if ok else (f"Sentinels still active: {len(w['enemies'])}." if w["enemies"] else "The NULL core door is still sealed or BYTE hasn't reached NULL."))
    return False,"Unknown mission objective."


def simulate_mission(mission_id:str, code:str)->tuple[bool,str,list[str]]:
    """Interpret the restricted AST against the mission world, returning only
    objective verdict and safe game logs. No user source is executed by Python."""
    try:
        tree=ast.parse(code)
        world=_world(mission_id);runtime=_Runtime(world);runtime.block(tree.body)
        passed,message=_goal(mission_id,world)
        return passed,message,runtime.logs[-40:]
    except GameCodeError as error:
        prefix=f"Line {error.line}: " if error.line else ""
        return False,prefix+error.message,[]
    except (_Return,_Break,_Continue):
        return False,"return, break, or continue appeared outside its valid block.",[]
    except (SyntaxError,TypeError,ValueError,ArithmeticError) as error:
        return False,"Safe interpreter stopped: "+str(error),[]
