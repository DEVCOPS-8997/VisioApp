from flask import Flask, render_template

import database
from config import Config
from modules.member1.routes import bp as member1_bp
from modules.member2.routes import bp as member2_bp
from modules.member3.routes import bp as member3_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    database.init_app(app)

    for blueprint in (member1_bp, member2_bp, member3_bp):
        app.register_blueprint(blueprint)

    @app.get("/")
    def index():
        return render_template("index.html")

    return app
