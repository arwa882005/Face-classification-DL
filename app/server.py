"""Local web app: python -m app.server"""
import argparse, os, threading, webbrowser
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from src.components import ROOT
from .library import EXPANDED, STRICT, VERIFICATION, Library, NotFound
from .pipeline import Runner

MAX_BYTES = 80 * 1024 * 1024
LOCAL = {'127.0.0.1', 'localhost', 'testserver'}


class PersonEdit(BaseModel):
    name: Optional[str] = Field(None, max_length=200)
    cover: Optional[str] = None
    favorite: Optional[bool] = None


class PhotoEdit(BaseModel):
    favorite: bool


class Delete(BaseModel):
    photos: list[str] = Field(min_length=1)


class Merge(BaseModel):
    target: str
    sources: list[str] = Field(min_length=1)


class Assign(BaseModel):
    faces: list[str] = Field(min_length=1)
    person: Optional[str] = None
    new: bool = False
    name: str = Field('', max_length=200)


class Answer(BaseModel):
    face: str
    person: str
    answer: Literal['same', 'different', 'unsure', 'assign']
    to: Optional[str] = None
    other: Optional[str] = None      # set when the question is about two groups


def build(folder=ROOT / 'library', components=None):
    library = Library(folder)
    runner = Runner(library, components)
    library.forget = runner.forget
    library.purge()
    app = FastAPI(title='FaceOrganizer')
    app.state.library, app.state.runner = library, runner

    @app.middleware('http')
    async def only_this_computer(request: Request, call_next):
        # Other websites open in the same browser must not be able to read or change the library
        origin = request.headers.get('origin')
        if request.url.hostname not in LOCAL or (origin and urlparse(origin).netloc != request.headers.get('host')):
            return JSONResponse(dict(detail='Local use only'), 403)
        return await call_next(request)

    @app.exception_handler(NotFound)
    async def not_found(request, error):
        return JSONResponse(dict(detail=f'Unknown {error.args[0]}'), 404)

    @app.exception_handler(ValueError)
    async def invalid(request, error):
        return JSONResponse(dict(detail=str(error)), 400)

    def state():
        return dict(library.view(), status=runner.status)

    @app.get('/api/state')
    def get_state():
        return state()

    @app.get('/api/status')
    def get_status():
        return runner.status

    @app.post('/api/photos')
    def add_photo(file: UploadFile):
        data = file.file.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            return dict(status='too_large', id=None)
        status, pid = library.add_photo(file.filename or '', data)
        return dict(status=status, id=pid)

    @app.post('/api/process')
    def process():
        if not runner.start():
            raise HTTPException(409, 'Processing is already running')
        return runner.status

    @app.patch('/api/people/{pid}')
    def edit_person(pid: str, body: PersonEdit):
        if body.name is not None or body.cover is not None:
            library.edit_person(pid, body.name, body.cover)
        if body.favorite is not None:
            library.favorite('people', pid, body.favorite)
        return state()

    @app.post('/api/photos/delete')
    def delete_photos(body: Delete):
        # The lock also keeps a run from starting while files are moved
        if not runner.busy.acquire(blocking=False):
            raise HTTPException(409, 'Processing is running')
        try:
            library.delete_photos(body.photos)
        finally:
            runner.busy.release()
        return state()

    @app.patch('/api/photos/{pid}')
    def edit_photo(pid: str, body: PhotoEdit):
        library.favorite('photos', pid, body.favorite)
        return state()

    @app.post('/api/merge')
    def merge(body: Merge):
        library.merge(body.target, body.sources)
        return state()

    @app.post('/api/assign')
    def assign(body: Assign):
        target = library.assign(body.faces, body.person, body.new, body.name)
        return dict(state(), target=target)

    @app.get('/api/review')
    def review():
        return dict(questions=library.review(),
                    thresholds=dict(strict=STRICT, grouping=EXPANDED, verification=VERIFICATION))

    @app.post('/api/review')
    def answer(body: Answer):
        if body.other and body.answer != 'assign':
            library.answer_people(body.other, body.person, body.answer)
        else:
            library.answer(body.face, body.person, body.answer, body.to)
        return state()

    @app.post('/api/review/revisit')
    def revisit():
        library.revisit()
        return state()

    @app.post('/api/undo')
    def undo():
        library.undo()
        return state()

    @app.get('/media/{kind}/{key}')
    def media(kind: Literal['thumb', 'preview', 'face', 'original'], key: str):
        path = library.media(kind, key)
        if not path.is_file():
            raise HTTPException(404, 'The photo file is missing')
        return FileResponse(path, headers={'Cache-Control': 'private, max-age=86400'})

    site = Path(__file__).resolve().parents[1] / 'frontend' / 'dist'
    if site.is_dir():
        app.mount('/', StaticFiles(directory=site, html=True))
    return app


def main():
    import uvicorn
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--library', type=Path, default=Path(os.environ.get('FACEORGANIZER_LIBRARY', ROOT / 'library')))
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    if not args.no_browser:
        threading.Timer(2, webbrowser.open, [f'http://127.0.0.1:{args.port}']).start()
    uvicorn.run(build(args.library), host='127.0.0.1', port=args.port, log_level='warning')


if __name__ == '__main__':
    main()
