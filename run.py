import argparse,json
from src.components import ROOT
from src.organizer import organize

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--config', type=str, default=str(ROOT/'arcface.json'),
                        help='Configuration file (default: arcface.json, Buffalo_L)')
    args=parser.parse_args()
    with open(args.config,encoding='utf-8-sig') as stream:
        config=json.load(stream)
    checkpoint = ROOT / config['embedder']['options']['checkpoint']
    if not checkpoint.is_file():
        parser.error(f'Missing checkpoint: {checkpoint}')
    path=organize(config)
    print(path)
    print((path/'summary.json').read_text())

if __name__=='__main__':
    main()
